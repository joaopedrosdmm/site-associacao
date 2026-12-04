import { S3Client, PutObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import { fileTypeFromBuffer } from 'file-type';
import sharp from 'sharp';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { error } from '@sveltejs/kit';
const s3 = () =>
	new S3Client({
		endpoint: process.env.S3_ENDPOINT,
		region: process.env.S3_REGION ?? 'fr-par',
		credentials: {
			accessKeyId: process.env.S3_ACCESS_KEY_ID ?? '',
			secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? ''
		}
	});
// Disk storage: STORAGE_DIR (absolute, also in production) or LOCAL_STORAGE_DIR (development only).
export const storageDir = () =>
	process.env.STORAGE_DIR ||
	(process.env.NODE_ENV !== 'production' ? process.env.LOCAL_STORAGE_DIR : undefined);
export async function storeFile(file: File, kind: 'proof' | 'image' | 'document') {
	if (file.size > 8 * 1024 * 1024 || file.size === 0)
		error(400, 'O ficheiro deve ter entre 1 byte e 8 MB.');
	let bytes = Buffer.from(await file.arrayBuffer());
	const detected = await fileTypeFromBuffer(bytes);
	if (
		!detected ||
		![
			'image/jpeg',
			'image/png',
			'image/webp',
			...(kind !== 'image' ? ['application/pdf'] : [])
		].includes(detected.mime)
	)
		error(400, 'Usa JPG, PNG, WebP ou PDF para documentos e comprovativos.');
	if (kind === 'document' && detected.mime !== 'application/pdf')
		error(400, 'Os documentos devem ser PDF.');
	let mime = detected.mime;
	if (mime.startsWith('image/')) {
		try {
			bytes = await sharp(bytes, { limitInputPixels: 25000000 })
				.rotate()
				.resize({ width: 2000, height: 2000, fit: 'inside', withoutEnlargement: true })
				.webp({ quality: 85 })
				.toBuffer();
		} catch {
			error(400, 'A imagem está danificada ou excede as dimensões permitidas.');
		}
		mime = 'image/webp';
	}
	const id = crypto.randomUUID(),
		key = `${kind}/${id}`;
	const dir = storageDir();
	if (dir) {
		const path = resolve(dir, kind);
		await mkdir(path, { recursive: true });
		await writeFile(resolve(path, id), bytes, { mode: 0o600 });
	} else
		await s3().send(
			new PutObjectCommand({
				Bucket: process.env.S3_BUCKET,
				Key: key,
				Body: bytes,
				ContentType: mime,
				ServerSideEncryption: 'AES256'
			}),
			{ abortSignal: AbortSignal.timeout(15000) }
		);
	return { id, key, mime, size: bytes.length };
}
export async function getFile(key: string) {
	if (!/^(image|proof|document)\/[a-f0-9-]{36}$/.test(key)) error(400, 'Ficheiro inválido.');
	const dir = storageDir();
	if (dir) return readFile(resolve(dir, key));
	const r = await s3().send(new GetObjectCommand({ Bucket: process.env.S3_BUCKET, Key: key }), {
		abortSignal: AbortSignal.timeout(15000)
	});
	return Buffer.from(await r.Body!.transformToByteArray());
}
