import { describe, it, expect } from 'vitest';
import {
	contribution,
	firstPeriod,
	lisbonMonth,
	adult,
	applicationSchema,
	contentSchema,
	draftSchema,
	offerActive,
	validateKind
} from '../src/lib/validation';
import { application, article } from './fixtures';
describe('contribuições em cêntimos', () => {
	it('separa quota, extra e joia', () =>
		expect(contribution(350, 4)).toEqual({ quota: 400, extra: 1000, joining: 1000, total: 2400 }));
	it.each([0, 99, 1000001, NaN, Infinity, 100.5])('rejeita montante adulterado %s', (value) =>
		expect(() => contribution(value, 6)).toThrow()
	);
	it.each([0, 13, 1.5, NaN])('rejeita período inválido %s', (value) =>
		expect(() => contribution(100, value)).toThrow()
	);
	it('calcula quota mínima anual sem extra', () => expect(contribution(100, 12).total).toBe(2200));
});
describe('primeiro período de quotas', () => {
	it.each([
		[1, 'anual', '2026-02-01', '2026-12-31', 11],
		[1, 'semestral', '2026-02-01', '2026-06-30', 5],
		[3, 'semestral', '2026-04-01', '2026-06-30', 3],
		[6, 'semestral', '2026-07-01', '2026-12-31', 6],
		[8, 'anual', '2026-09-01', '2026-12-31', 4],
		[8, 'semestral', '2026-09-01', '2026-12-31', 4],
		[11, 'anual', '2026-12-01', '2026-12-31', 1],
		[12, 'anual', '2027-01-01', '2027-12-31', 12],
		[12, 'semestral', '2027-01-01', '2027-06-30', 6]
	] as const)('aprovação no mês %i (%s) cobre %s a %s', (month, periodicity, start, end, months) =>
		expect(firstPeriod({ year: 2026, month }, periodicity)).toMatchObject({ start, end, months })
	);
	it('usa o mês de Lisboa', () => {
		// Summer time (UTC+1): 23:30 UTC on 30 June is already July in Lisbon.
		expect(lisbonMonth(new Date('2026-06-30T23:30:00Z'))).toEqual({ year: 2026, month: 7 });
		expect(lisbonMonth(new Date('2026-12-31T23:30:00Z'))).toEqual({ year: 2026, month: 12 });
	});
});
describe('adesão e conteúdo', () => {
	it('aceita candidatura e mantém preferências desmarcadas', () =>
		expect(applicationSchema.parse(application).emailNews).toBe(false));
	it('aceita exatamente 18 anos na data de Lisboa', () =>
		expect(adult('2008-10-01', '2026-10-01')).toBe(true));
	it('rejeita menor mesmo perto do aniversário', () =>
		expect(adult('2008-10-02', '2026-10-01')).toBe(false));
	it('rejeita data inexistente', () => expect(adult('2000-02-31', '2026-10-01')).toBe(false));
	it.each([
		'name',
		'citizenCard',
		'nif',
		'address',
		'postcode',
		'locality',
		'parish',
		'municipality',
		'district',
		'country',
		'phone',
		'email'
	])('exige %s', (key) =>
		expect(applicationSchema.safeParse({ ...application, [key]: '' }).success).toBe(false)
	);
	it('não aceita direitos fornecidos pelo cliente', () =>
		expect(applicationSchema.safeParse({ ...application, status: 'active' }).success).toBe(false));
	it('exige consentimentos de candidatura', () =>
		expect(applicationSchema.safeParse({ ...application, regulation: false }).success).toBe(false));
	it('não interpreta HTML e rejeita formato de bloco arbitrário', () => {
		expect(
			contentSchema.parse({
				...article,
				blocks: [{ type: 'paragraph', text: '<script>alert(1)</script>' }]
			}).blocks[0].text
		).toContain('<script>');
		expect(
			contentSchema.safeParse({ ...article, blocks: [{ type: 'html', text: 'x' }] }).success
		).toBe(false);
	});
	it('rejeita URL javascript', () =>
		expect(contentSchema.safeParse({ ...article, website: 'javascript:alert(1)' }).success).toBe(
			false
		));
	it('exige condições e início da oferta', () =>
		expect(() => validateKind('offer', { ...article, conditions: '' })).toThrow());
	it('filtra início futuro e fim passado', () => {
		expect(offerActive({ ...article, starts: '2099-01-01' }, '2026-10-01')).toBe(false);
		expect(offerActive({ ...article, ends: '2026-09-30' }, '2026-10-01')).toBe(false);
		expect(offerActive({ ...article, ends: '2026-10-01' }, '2026-10-01')).toBe(true);
	});
});

describe('editorial activity and document rules', () => {
	it('requires date and location for an activity', () => {
		expect(() => validateKind('activity', { ...article, starts: '' })).toThrow();
		expect(() => validateKind('activity', { ...article, location: '' })).toThrow();
	});
	it('allows optional activity time but validates it when supplied', () => {
		expect(contentSchema.safeParse({ ...article, time: '' }).success).toBe(true);
		expect(contentSchema.safeParse({ ...article, time: '24:90' }).success).toBe(false);
	});
	it('rejects reversed end dates', () =>
		expect(
			contentSchema.safeParse({ ...article, starts: '2026-12-02', ends: '2026-12-01' }).success
		).toBe(false));
	it('requires document PDF, year and category', () =>
		expect(() => validateKind('document', article)).toThrow());
});

it('preserves the full 100-block initiative plus migrated problem and proposal', () => {
	const blocks = Array.from({ length: 102 }, () => ({ type: 'paragraph', text: 'Preserved text' }));
	expect(contentSchema.parse({ ...article, blocks }).blocks).toHaveLength(102);
	expect(() => contentSchema.parse({ ...article, blocks: [...blocks, blocks[0]] })).toThrow();
});
it('allows partial board drafts but requires complete published entries', () => {
	const content = { ...article, people: [{ name: 'Pessoa', role: '', group: '', image: '' }] };
	expect(draftSchema.parse(content).people[0].name).toBe('Pessoa');
	expect(() => contentSchema.parse(content)).toThrow();
});
