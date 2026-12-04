import { z } from 'zod';
import { association } from './association';
const { fees } = association;
export class RuleError extends Error {
	constructor(
		message: string,
		public fieldErrors: Record<string, string> = {}
	) {
		super(message);
	}
}
export function validDate(value: string) {
	return (
		/^\d{4}-\d{2}-\d{2}$/.test(value) &&
		!Number.isNaN(Date.parse(value)) &&
		new Date(value).toISOString().slice(0, 10) === value
	);
}
export const euro = (cents: number) =>
	new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' }).format(cents / 100);
/** Euros without cents when the value is whole, for prose such as "1 € por mês". */
export const euroShort = (cents: number) =>
	new Intl.NumberFormat('pt-PT', {
		style: 'currency',
		currency: 'EUR',
		minimumFractionDigits: cents % 100 ? 2 : 0
	}).format(cents / 100);
export function contribution(monthly: number, months: number) {
	if (
		!Number.isSafeInteger(monthly) ||
		monthly < fees.monthly ||
		monthly > 100000 ||
		!Number.isInteger(months) ||
		months < 1 ||
		months > 12
	)
		throw new RuleError('Contribuição ou período inválido.');
	return {
		quota: fees.monthly * months,
		extra: (monthly - fees.monthly) * months,
		joining: fees.joining,
		total: monthly * months + fees.joining
	};
}
/** Calendar month (1–12) in Lisbon, where the association bills quotas. */
export function lisbonMonth(date: Date) {
	const parts = new Intl.DateTimeFormat('en-GB', {
		timeZone: 'Europe/Lisbon',
		year: 'numeric',
		month: 'numeric'
	}).formatToParts(date);
	const part = (type: string) => Number(parts.find((p) => p.type === type)?.value);
	return { year: part('year'), month: part('month') };
}
/**
 * First quota period: from the month after approval to the end of the current calendar
 * cycle (December for annual; June or December for semestral).
 */
export function firstPeriod(
	approval: { year: number; month: number },
	periodicity: 'semestral' | 'anual'
) {
	const year = approval.month === 12 ? approval.year + 1 : approval.year;
	const startMonth = approval.month === 12 ? 1 : approval.month + 1;
	const endMonth = periodicity === 'semestral' && startMonth <= 6 ? 6 : 12;
	const pad = (n: number) => String(n).padStart(2, '0');
	const lastDay = new Date(Date.UTC(year, endMonth, 0)).getUTCDate();
	return {
		year,
		startMonth,
		endMonth,
		months: endMonth - startMonth + 1,
		start: `${year}-${pad(startMonth)}-01`,
		end: `${year}-${pad(endMonth)}-${pad(lastDay)}`
	};
}
export function adult(
	date: string,
	today = new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Lisbon' })
) {
	if (!validDate(date)) return false;
	const [y, m, d] = today.split('-').map(Number);
	const [by, bm, bd] = date.split('-').map(Number);
	return y - by - (m < bm || (m === bm && d < bd) ? 1 : 0) >= 18 && y - by < 120;
}
const short = z.string().trim().min(1, 'Campo obrigatório.').max(200);
export const applicationSchema = z
	.object({
		monthly: z.number().int().min(fees.monthly).max(100000),
		periodicity: z.enum(['semestral', 'anual']),
		name: short,
		citizenCard: short,
		nif: z.string().regex(/^\d{9}$/, 'Indique 9 algarismos.'),
		sex: z.enum(['', 'F', 'M', 'outro']).default(''),
		birthDate: z
			.string()
			.refine((v) => adult(v), 'A adesão pública destina-se a maiores de 18 anos.'),
		passport: z.string().max(100).default(''),
		country: short,
		postcode: short,
		address: short,
		locality: short,
		parish: short,
		municipality: short,
		district: short,
		phone: z.string().trim().min(7).max(30),
		email: z
			.email()
			.max(254)
			.transform((v) => v.toLowerCase()),
		emailNews: z.boolean().default(false),
		smsNews: z.boolean().default(false),
		whatsapp: z.boolean().default(false),
		regulation: z.literal(true, { error: 'É necessário aceitar o regulamento.' }),
		dataConsent: z.literal(true, {
			error: 'É necessário aceitar o tratamento dos dados da candidatura.'
		})
	})
	.strict();
export type ApplicationInput = z.infer<typeof applicationSchema>;
export const blockSchema = z
	.object({
		type: z.enum(['paragraph', 'heading', 'bullet']),
		text: z.string().trim().min(1).max(5000)
	})
	.strict();
const contact = z.string().trim().max(200).default('');
export const draftSchema = z
	.object({
		title: short,
		summary: z.string().trim().max(400).default(''),
		blocks: z
			.array(blockSchema.extend({ text: z.string().trim().max(5000) }))
			.max(102)
			.default([]),
		images: z.array(z.uuid()).max(6).default([]),
		author: contact,
		people: z
			.array(
				z.object({
					name: contact,
					role: contact,
					group: contact,
					image: z.union([z.literal(''), z.uuid()]).default('')
				})
			)
			.max(50)
			.default([]),
		attachments: z.array(z.uuid()).max(10).default([]),
		attachmentNames: z.record(z.uuid(), z.string().trim().max(200)).optional(),
		time: z
			.string()
			.refine((v) => !v || /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(v), 'Hora inválida.')
			.default(''),
		year: z
			.string()
			.regex(/^$|^[0-9]{4}$/)
			.default(''),
		location: contact,
		category: contact,
		businessEmail: z.union([z.literal(''), z.email()]).default(''),
		businessPhone: contact,
		website: z.union([z.literal(''), z.url().refine((v) => /^https?:\/\//.test(v))]).default(''),
		benefitType: z.enum(['percentage', 'fixed', 'other']).default('other'),
		benefit: contact,
		conditions: z.string().max(5000).default(''),
		exclusions: z.string().max(3000).default(''),
		starts: z
			.string()
			.refine((v) => !v || validDate(v), 'Data inválida.')
			.default(''),
		ends: z
			.string()
			.refine((v) => !v || validDate(v), 'Data inválida.')
			.default('')
	})
	.strict();
export const contentSchema = draftSchema
	.extend({
		summary: z.string().trim().min(10).max(400),
		people: z
			.array(
				z.object({
					name: short,
					role: short,
					group: short,
					image: z.union([z.literal(''), z.uuid()]).default('')
				})
			)
			.max(50)
			.default([]),
		blocks: z.array(blockSchema).min(1).max(102)
	})
	.refine((v) => !v.ends || (!!v.starts && v.ends >= v.starts), {
		message: 'A data de fim deve ser igual ou posterior ao início.',
		path: ['ends']
	});
export type Content = z.infer<typeof contentSchema>;
export function validateKind(kind: string, c: Content) {
	if (kind === 'activity' && (!c.starts || !c.location))
		throw new RuleError('Indique data e local da atividade.', {
			...(!c.starts ? { starts: 'Indique a data da atividade.' } : {}),
			...(!c.location ? { location: 'Indique o local da atividade.' } : {})
		});
	if (kind === 'document' && (!c.attachments.length || !c.year || !c.category))
		throw new RuleError('Indique PDF, ano e categoria.', {
			...(!c.attachments.length ? { attachments: 'Adicione um PDF.' } : {}),
			...(!c.year ? { year: 'Indique o ano.' } : {}),
			...(!c.category ? { category: 'Indique a categoria.' } : {})
		});
	if (kind === 'provider' && (!c.category || !c.location))
		throw new RuleError('Indique categoria e zona ou morada.', {
			...(!c.category ? { category: 'Indique a categoria.' } : {}),
			...(!c.location ? { location: 'Indique a zona ou morada.' } : {})
		});
	if (kind === 'offer' && (!c.benefit || !c.conditions || !c.starts))
		throw new RuleError('Indique benefício, condições e data de início.', {
			...(!c.benefit ? { benefit: 'Indique o benefício.' } : {}),
			...(!c.conditions ? { conditions: 'Indique as condições.' } : {}),
			...(!c.starts ? { starts: 'Indique a data de início.' } : {})
		});
	if ((c.starts && !validDate(c.starts)) || (c.ends && !validDate(c.ends)))
		throw new RuleError('Data inválida.');
}
export function offerActive(
	c: Content,
	today = new Date().toLocaleDateString('en-CA', { timeZone: 'Europe/Lisbon' })
) {
	return !!c.starts && c.starts <= today && (!c.ends || c.ends >= today);
}
export const categories = [
	'Alimentação',
	'Comércio',
	'Saúde e bem-estar',
	'Casa e reparações',
	'Educação',
	'Serviços',
	'Outros'
];
