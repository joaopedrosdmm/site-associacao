import { describe, expect, it } from 'vitest';
import { newsListing, newsQuery } from '../src/lib/listing';

const listing = (query: string) => newsListing(new URLSearchParams(query));

describe('news listing query', () => {
	it('accepts only the known types', () => {
		expect(listing('tipo=atividades')).toMatchObject({ type: 'atividades', kind: 'activity' });
		expect(listing('tipo=noticias')).toMatchObject({ type: 'noticias', kind: 'news' });
		for (const tipo of ['', 'outra', 'constructor', 'toString', '__proto__'])
			expect(listing('tipo=' + tipo)).toMatchObject({ type: '', kind: null });
	});
	it.each([
		['', 12],
		['n=abc', 12],
		['n=-5', 12],
		['n=13', 24],
		['n=24', 24],
		['n=1e400', 240],
		['n=999', 240]
	])('%s shows %i', (query, shown) => expect(listing(query).shown).toBe(shown));
	it('builds links', () => {
		expect(newsQuery('')).toBe('/noticias');
		expect(newsQuery('atividades')).toBe('?tipo=atividades');
		expect(newsQuery('noticias', 24)).toBe('?tipo=noticias&n=24');
	});
});
