import { error, redirect } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { db } from '#lib/server/db.ts';
import { contents } from '#lib/server/schema.ts';
import { admin } from '#lib/server/access.ts';
import { draftSchema } from '#lib/validation.ts';
export async function load({ locals, params }) {
	if (!locals.user) redirect(303, '/admin/login');
	if (!locals.adminVerified) redirect(303, '/admin');
	admin(locals);
	const [item] = await db.select().from(contents).where(eq(contents.id, params.id));
	if (!item) error(404);
	return { item: { ...item, draft: draftSchema.parse(item.draft) } };
}
