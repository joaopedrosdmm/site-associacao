import { db } from './db';
import { contents } from './schema';
import { and, eq, isNotNull, desc } from 'drizzle-orm';
import { offerActive, draftSchema } from '../validation';
export async function publicContents() {
	const rows = await db
		.select({
			id: contents.id,
			slug: contents.slug,
			kind: contents.publishedKind,
			providerId: contents.publishedProviderId,
			content: contents.published,
			date: contents.publishedAt,
			representative: contents.publishedRepresentativeConfirmed
		})
		.from(contents)
		.where(and(isNotNull(contents.published), eq(contents.suspended, false)))
		.orderBy(desc(contents.publishedAt));
	const providers = new Set(
		rows.filter((r) => r.kind === 'provider' && r.representative).map((r) => r.id)
	);
	return rows
		.filter((r) =>
			r.kind === 'provider'
				? providers.has(r.id)
				: r.kind === 'offer'
					? providers.has(r.providerId ?? '') && offerActive(r.content!)
					: true
		)
		.map(({ representative: _r, ...r }) => {
			const content = draftSchema.parse(r.content);
			if (['provider', 'offer'].includes(r.kind ?? '')) content.author = '';
			return { ...r, kind: r.kind!, content, author: content.author || null };
		});
}
