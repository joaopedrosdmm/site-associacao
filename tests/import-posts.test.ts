import { describe, it, expect } from 'vitest';
import {
	buildContent,
	checkManifestRules,
	evidenceOf,
	parseManifest,
	publishedAtOf,
	resolveInside
} from '../scripts/import-posts-manifest';
import { eventPast } from '../src/lib/presentation';
import { contentSchema } from '../src/lib/validation';

const sha = 'a'.repeat(64);
const image = (overrides = {}) => ({
	file: 'images/cartaz.jpg',
	sha256: sha,
	role: 'poster',
	credit: 'Associação Exemplo',
	rightsBasis: 'associacao-own',
	identifiablePeople: false,
	peopleAuthorization: '',
	approved: true,
	...overrides
});
const item = (overrides: Record<string, unknown> = {}) => ({
	id: 'social-fb-20260915-concentracao',
	slug: 'concentracao-mega-craque',
	kind: 'activity',
	sources: [
		{
			network: 'facebook',
			postedAt: '2026-09-15T20:50:00+01:00',
			url: 'https://www.facebook.com/x'
		},
		{
			network: 'instagram',
			postedAt: '2026-09-13T12:26:00+01:00',
			url: 'https://www.instagram.com/p/x/'
		}
	],
	content: {
		title: 'Concentração pelo Mega Craque',
		summary: 'Concentração junto ao Mega Craque.',
		blocks: [{ type: 'paragraph', text: 'Texto completo do cartaz.' }],
		author: 'Associação Exemplo',
		starts: '2026-09-15',
		time: '18:00',
		location: 'Mega Craque'
	},
	posterTranscribed: true,
	images: [image()],
	...overrides
});
const manifest = (items: unknown[] = [item()]) => ({
	version: 1,
	approvedBy: 'Direção',
	approvedAt: '2026-11-19',
	items
});
const rules = (items: unknown[]) =>
	checkManifestRules(parseManifest(manifest(items)), new Date('2026-11-19T12:00:00Z'));

describe('manifesto de importação das redes sociais', () => {
	it('aceita um item válido', () => expect(rules([item()])).toEqual([]));
	it.each([
		['chave desconhecida', { extra: true }],
		['slug inválido', { slug: 'Concentração' }],
		['id fora do padrão', { id: 'fb-123' }],
		['tipo não importável', { kind: 'offer' }],
		['imagem não aprovada', { images: [image({ approved: false })] }],
		['direitos de terceiros', { images: [image({ rightsBasis: 'third-party' })] }],
		[
			'ligação fora das redes',
			{
				sources: [
					{
						network: 'facebook',
						postedAt: '2026-09-15T20:50:00+01:00',
						url: 'https://example.org/x'
					}
				]
			}
		],
		[
			'data sem fuso',
			{
				sources: [
					{ network: 'facebook', postedAt: '2026-09-15 20:50', url: 'https://www.facebook.com/x' }
				]
			}
		],
		[
			'ligação sem https',
			{
				sources: [
					{
						network: 'facebook',
						postedAt: '2026-09-15T20:50:00+01:00',
						url: 'http://www.facebook.com/x'
					}
				]
			}
		],
		[
			'fonte sem ligação',
			{ sources: [{ network: 'facebook', postedAt: '2026-09-15T20:50:00+01:00' }] }
		],
		[
			'ligação de outra rede',
			{
				sources: [
					{
						network: 'instagram',
						postedAt: '2026-09-15T20:50:00+01:00',
						url: 'https://www.facebook.com/x'
					}
				]
			}
		],
		['mais de seis imagens', { images: Array.from({ length: 7 }, () => image()) }],
		[
			'conteúdo com campo não permitido',
			{ content: { ...item().content, website: 'https://x.pt' } }
		]
	])('recusa %s', (_, overrides) =>
		expect(() => parseManifest(manifest([item(overrides)]))).toThrow()
	);
	it('recusa uma data de aprovação impossível', () =>
		expect(() => parseManifest({ ...manifest(), approvedAt: '2026-13-45' })).toThrow());
	it('recusa ids e slugs repetidos', () =>
		expect(rules([item(), item()])).toEqual(
			expect.arrayContaining([
				expect.stringContaining('id repetido'),
				expect.stringContaining('slug repetido')
			])
		));
	it('recusa pessoas identificáveis sem autorização registada', () =>
		expect(rules([item({ images: [image({ identifiablePeople: true })] })])[0]).toContain(
			'sem autorização'
		));
	it('aceita pessoas identificáveis com autorização registada', () =>
		expect(
			rules([
				item({ images: [image({ identifiablePeople: true, peopleAuthorization: 'Ata 3/2026' })] })
			])
		).toEqual([]));
	it('exige a transcrição do cartaz', () =>
		expect(rules([item({ posterTranscribed: false })])[0]).toContain('cartaz'));
	it('recusa atividade sem data ou local', () => {
		expect(rules([item({ content: { ...item().content, starts: '' } })])[0]).toContain('data');
		expect(rules([item({ content: { ...item().content, location: '' } })])[0]).toContain('local');
	});
	it('recusa data de publicação futura', () =>
		expect(
			rules([
				item({
					sources: [
						{
							network: 'facebook',
							postedAt: '2026-12-01T10:00:00+00:00',
							url: 'https://www.facebook.com/x'
						}
					]
				})
			])[0]
		).toContain('futura'));
	it('recusa uma data de publicação impossível', () =>
		expect(
			rules([
				item({
					sources: [
						{
							network: 'facebook',
							postedAt: '2026-02-31T10:00:00+00:00',
							url: 'https://www.facebook.com/x'
						}
					]
				})
			])[0]
		).toContain('inválida'));
	it('usa a publicação mais antiga como data', () =>
		expect(publishedAtOf(parseManifest(manifest()).items[0]).toISOString()).toBe(
			'2026-09-13T11:26:00.000Z'
		));
	it('acrescenta o crédito das imagens e respeita o esquema do site', () => {
		const ids = [crypto.randomUUID()];
		const content = buildContent(parseManifest(manifest()).items[0], ids);
		expect(content.images).toEqual(ids);
		expect(content.blocks.at(-1)).toEqual({
			type: 'paragraph',
			text: 'Imagens: Associação Exemplo'
		});
		expect(contentSchema.safeParse(content).success).toBe(true);
	});
	it('não acrescenta crédito sem imagens', () =>
		expect(
			buildContent(
				parseManifest(manifest([item({ images: [], posterTranscribed: false })])).items[0],
				[]
			).blocks
		).toHaveLength(1));
	it('a prova de proveniência não contém texto livre, nomes nem ficheiros', () => {
		const named = manifest([item({ images: [image({ credit: 'Maria Silva' })] })]);
		const evidence = JSON.stringify(
			evidenceOf(parseManifest({ ...named, approvedBy: 'João Exemplo' }))
		);
		expect(evidence).toContain(sha);
		for (const text of [
			'Texto completo do cartaz',
			'Concentração junto',
			'cartaz.jpg',
			'Maria Silva',
			'João Exemplo'
		])
			expect(evidence).not.toContain(text);
	});
	it('recusa ficheiros fora da pasta do manifesto', () => {
		expect(resolveInside('/tmp/manifesto', 'images/a.jpg')).toBe('/tmp/manifesto/images/a.jpg');
		expect(() => resolveInside('/tmp/manifesto', '../segredo.jpg')).toThrow();
		expect(() => resolveInside('/tmp/manifesto', '/etc/passwd')).toThrow();
		expect(() => resolveInside('/tmp/manifesto', '.')).toThrow();
	});
});

describe('atividades já realizadas', () => {
	const now = new Date('2026-11-19T23:30:00Z'); // still 19 November in Lisbon (UTC+0)
	it.each([
		[{ starts: '2026-11-18' }, true],
		[{ starts: '2026-11-19' }, false],
		[{ starts: '2026-11-20' }, false],
		[{ starts: '2026-11-10', ends: '2026-11-19' }, false],
		[{ starts: '2026-11-10', ends: '2026-11-18' }, true],
		[{ starts: '' }, false]
	])('%j → %s', (content, past) => expect(eventPast(content, now)).toBe(past));
	it('usa a data de Lisboa no horário de verão', () =>
		expect(eventPast({ starts: '2026-07-01' }, new Date('2026-07-01T23:30:00Z'))).toBe(true));
});
