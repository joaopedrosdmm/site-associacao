import { error } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { db } from '#lib/server/db.ts';
import { uploads } from '#lib/server/schema.ts';
import { publicContents } from '#lib/server/content.ts';
import { getFile } from '#lib/server/storage.ts';
import { allowedWidth, resizedImage } from '#lib/server/media-resize.ts';
import type { RequestHandler } from './$types';
export const GET: RequestHandler = async ({ params, locals, url }) => {
	const [file] = await db.select().from(uploads).where(eq(uploads.id, params.id));
	if (!file) error(404);
	let permitted =
		!!locals.user?.emailVerified && !!locals.administrator?.enabled && locals.adminVerified;
	if (!permitted && file.kind !== 'proof')
		permitted = (await publicContents()).some(
			(c) =>
				c.content.images.includes(file.id) ||
				c.content.people.some((p) => p.image === file.id) ||
				c.content.attachments.includes(file.id)
		);
	if (!permitted) error(404);
	// Only public images are resized; proofs and documents always serve the stored file.
	const width = file.kind === 'image' ? allowedWidth(url.searchParams.get('w')) : null;
	const resized = width
		? await resizedImage(file.id, width, async () => new Uint8Array(await getFile(file.key)))
		: null;
	return new Response(resized ?? new Uint8Array(await getFile(file.key)), {
		headers: {
			'content-type': resized ? 'image/webp' : file.mime,
			'content-disposition':
				file.kind === 'proof' ? 'attachment; filename="comprovativo"' : 'inline',
			'cache-control': 'private, no-store',
			'x-robots-tag': 'noindex',
			'content-security-policy': "default-src 'none'; sandbox"
		}
	});
};
