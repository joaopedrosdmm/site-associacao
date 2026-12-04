import 'dotenv/config';
import { describe, it, expect } from 'vitest';
import sharp from 'sharp';
import { unlink } from 'node:fs/promises';
import { resolve } from 'node:path';
import { storeFile, getFile, storageDir } from '../src/lib/server/storage';
describe('uploads privados', () => {
	it('rejeita SVG, conteúdo com extensão enganadora e ficheiro vazio', async () => {
		for (const file of [
			new File(['<svg onload="alert(1)"></svg>'], 'foto.jpg', { type: 'image/jpeg' }),
			new File(['not a PDF'], 'comprovativo.pdf', { type: 'application/pdf' }),
			new File([], 'empty.jpg')
		])
			await expect(storeFile(file, 'image')).rejects.toThrow();
	});
	it('recusa mais de 8 MB e caminhos de acesso arbitrários', async () => {
		await expect(
			storeFile(new File([new Uint8Array(8 * 1024 * 1024 + 1)], 'large.jpg'), 'image')
		).rejects.toThrow();
		await expect(getFile('../.env')).rejects.toThrow();
	});
	it('reencoda imagens, elimina metadados e persiste fora de static', async () => {
		const source = await sharp({
			create: { width: 20, height: 20, channels: 3, background: '#112d4a' }
		})
			.jpeg()
			.withMetadata()
			.toBuffer();
		const stored = await storeFile(
			new File([new Uint8Array(source)], 'imagem.jpg', { type: 'image/jpeg' }),
			'image'
		);
		try {
			expect(stored.mime).toBe('image/webp');
			const bytes = await getFile(stored.key);
			const meta = await sharp(bytes).metadata();
			expect(meta.format).toBe('webp');
			expect(meta.exif).toBeUndefined();
			expect(meta.icc).toBeUndefined();
			expect(stored.key).toMatch(/^image\//);
		} finally {
			await unlink(resolve(storageDir()!, stored.key));
		}
	});
});
