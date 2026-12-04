import { error } from '@sveltejs/kit';
import { publicContents } from '#lib/server/content.ts';
export async function load({ params, url }) {
	const item = (await publicContents()).find(
		(i) => i.slug === params.slug && ['news', 'activity', 'document'].includes(i.kind)
	);
	if (!item) error(404);
	return { item, url: url.href };
}
