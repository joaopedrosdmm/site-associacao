import { error, redirect } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { db } from '#lib/server/db.ts';
import { contents } from '#lib/server/schema.ts';
import { admin } from '#lib/server/access.ts';
export async function load({ locals, url }) {
	if (!locals.user) redirect(303, '/admin/login');
	if (!locals.adminVerified) redirect(303, '/admin');
	admin(locals);
	const id = url.searchParams.get('id');
	const [item] = id ? await db.select().from(contents).where(eq(contents.id, id)) : [];
	if (id && !item) error(404);
	const kind = item?.kind ?? url.searchParams.get('kind') ?? 'news';
	if (
		!['news', 'activity', 'provider', 'offer', 'document', 'page'].includes(kind) ||
		(!id && kind === 'page')
	)
		error(404);
	return {
		item: item ?? null,
		kind,
		providers: await db
			.select({ id: contents.id, title: contents.draft })
			.from(contents)
			.where(eq(contents.kind, 'provider'))
	};
}
