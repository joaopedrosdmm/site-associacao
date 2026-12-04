import { association } from '#lib/association.ts';
import { publicContents } from '#lib/server/content.ts';
export async function load({ url }) {
	const items = await publicContents();
	return {
		origin: url.origin,
		news: items.filter((i) => ['news', 'activity'].includes(i.kind)).slice(0, 3),
		photoAllowed:
			!!association.heroImage &&
			(process.env.NODE_ENV !== 'production' || process.env.COMMUNITY_PHOTO_APPROVED === 'true')
	};
}
