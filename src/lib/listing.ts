/** /noticias filtering and paging through ?tipo= and ?n=, so the links work without JavaScript. */
export const newsTypes: Record<string, 'news' | 'activity'> = {
	noticias: 'news',
	atividades: 'activity'
};
export const pageSize = 12;
export const maxShown = 240;

export function newsListing(params: URLSearchParams) {
	const tipo = params.get('tipo') ?? '';
	const type = Object.hasOwn(newsTypes, tipo) ? tipo : '';
	const requested = Number(params.get('n')) || 0;
	const shown = Math.min(Math.max(pageSize, Math.ceil(requested / pageSize) * pageSize), maxShown);
	return { type, kind: type ? newsTypes[type] : null, shown };
}

/** Link to a listing state; `/noticias` when nothing is set. */
export function newsQuery(type: string, shown = 0) {
	const parts = [type && 'tipo=' + type, shown && 'n=' + shown].filter(Boolean);
	return parts.length ? '?' + parts.join('&') : '/noticias';
}
