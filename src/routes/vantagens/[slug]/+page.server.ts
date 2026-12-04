import { error } from '@sveltejs/kit';
import { association } from '#lib/association.ts';
import { eq } from 'drizzle-orm';
import { publicContents } from '#lib/server/content.ts';
import { db } from '#lib/server/db.ts';
import { contents } from '#lib/server/schema.ts';
export async function load({ params, url }: { params: { slug: string }; url: URL }) {
	if (!association.features.partners) error(404);
	const all = await publicContents();
	const item = all.find((c) => c.slug === params.slug && ['provider', 'offer'].includes(c.kind));
	if (!item) {
		const [old] = await db
			.select({ kind: contents.kind, published: contents.published })
			.from(contents)
			.where(eq(contents.slug, params.slug));
		if (!old?.published || !['provider', 'offer'].includes(old.kind)) error(404);
		return { item: null, provider: null, offers: [], url: url.href };
	}
	return {
		item,
		provider:
			item.kind === 'offer'
				? (all.find((c) => c.kind === 'provider' && c.id === item.providerId) ?? null)
				: null,
		offers: all.filter((c) => c.kind === 'offer' && c.providerId === item.id),
		url: url.href
	};
}
