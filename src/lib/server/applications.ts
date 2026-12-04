import { eq } from 'drizzle-orm';
import { error } from '@sveltejs/kit';
import { z } from 'zod';
import { db } from './db';
import { applications, audit, outbox } from './schema';
import { admin } from './access';
import { deliver } from './mail';
import { applicationSchema, contribution, euro, validDate } from '../validation';
import { site } from '../site';
import { applicationRef } from '../presentation';
export const applicationReviewSchema = z
	.object({
		id: z.string(),
		action: z.enum(['approve', 'activate', 'changes', 'rejected', 'correct']),
		note: z.string().max(2000).optional(),
		start: z.string().optional(),
		end: z.string().optional(),
		months: z.number().int().optional(),
		amount: z.number().int().optional(),
		number: z.string().max(80).optional(),
		confirmed: z.boolean().optional(),
		details: applicationSchema.optional(),
		revision: z.number().int().nonnegative().optional()
	})
	.strict();
export async function reviewApplication(
	locals: App.Locals,
	input: z.infer<typeof applicationReviewSchema>
) {
	const actor = admin(locals),
		mailId = crypto.randomUUID();
	const notification = await db.transaction(async (tx) => {
		const [a] = await tx
			.select()
			.from(applications)
			.where(eq(applications.id, input.id))
			.for('update');
		if (!a) error(404, 'Candidatura não encontrada.');
		let body = '';
		let patch: Partial<typeof applications.$inferInsert> = { updatedAt: new Date() };
		if (input.action === 'approve') {
			if (a.state !== 'review') error(409, 'Esta candidatura não está em análise.');
			const amount = contribution(a.details.monthly, input.months ?? 0);
			if (
				!input.confirmed ||
				!validDate(input.start ?? '') ||
				!validDate(input.end ?? '') ||
				input.end! < input.start! ||
				input.amount !== amount.total
			)
				error(400, 'Confirme o período e o montante discriminado.');
			patch = {
				...patch,
				state: 'payment',
				periodStart: input.start,
				periodEnd: input.end,
				months: input.months,
				amount: amount.total,
				note: null
			};
			body = `Candidatura aprovada. Referência: ${applicationRef(a.id)}\nBeneficiário: ${site.beneficiary}\nIBAN: ${site.iban}\nPeríodo: ${input.start} a ${input.end} (${input.months} meses)\nQuota: ${euro(amount.quota)}\nContribuição adicional: ${euro(amount.extra)}\nJoia: ${euro(amount.joining)}\nTotal: ${euro(amount.total)}\nIndica a referência na transferência e responde com o comprovativo. A admissão só fica concluída após confirmação administrativa.`;
		} else if (input.action === 'activate') {
			if (a.state === 'active') return null;
			if (
				a.state !== 'payment' ||
				!input.confirmed ||
				!input.number?.trim() ||
				input.amount !== a.amount
			)
				error(400, 'Confirme o recebimento bancário e o número oficial do QuotaGest.');
			patch = { ...patch, state: 'active', number: input.number.trim(), paidAt: new Date() };
			body = `Bem-vindo à ${site.name}! A admissão está concluída. Número de sócio: ${input.number.trim()}. Referência: ${applicationRef(a.id)}. Não é necessário criar conta no site.`;
		} else if (input.action === 'correct') {
			if (!['review', 'changes'].includes(a.state) || !input.details || !input.note?.trim())
				error(400, 'Indique os dados corrigidos e o motivo.');
			// History is append-only: its length identifies the version originally edited.
			if (input.revision !== a.history.length)
				error(409, 'Esta candidatura foi alterada. Recarrega antes de corrigir.');
			const d = input.details;
			if (
				d.email !== a.email ||
				['regulation', 'dataConsent', 'emailNews', 'smsNews', 'whatsapp'].some(
					(k) => d[k as keyof typeof d] !== a.details[k as keyof typeof d]
				)
			)
				error(400, 'O e-mail e os consentimentos originais não podem ser alterados aqui.');
			patch = { ...patch, details: d, state: 'review', note: input.note.trim() };
		} else {
			if (a.state === input.action && a.note === input.note?.trim()) return null;
			if (!['review', 'changes'].includes(a.state) || !input.note?.trim())
				error(400, 'Indique o motivo da decisão.');
			patch = { ...patch, state: input.action, note: input.note.trim() };
			body = `Candidatura ${applicationRef(a.id)}: ${input.action === 'changes' ? 'precisamos de esclarecimentos' : 'não aprovada'}.\n${input.note}\nResponde a este e-mail indicando a referência.`;
		}
		patch.history = [
			...a.history,
			{
				at: new Date().toISOString(),
				actor: actor.id,
				note: input.action + ': ' + (input.note ?? ''),
				...(input.action === 'correct' ? { details: a.details } : {})
			}
		];
		await tx.update(applications).set(patch).where(eq(applications.id, a.id));
		await tx.insert(audit).values({
			id: crypto.randomUUID(),
			actor: actor.id,
			action: 'application:' + input.action,
			target: a.id
		});
		if (body)
			await tx.insert(outbox).values({
				id: mailId,
				recipient: a.email,
				subject: 'Atualização da candidatura ' + site.name,
				body
			});
		return body ? { email: a.email, body } : null;
	});
	if (notification)
		try {
			await deliver(
				mailId,
				notification.email,
				'Atualização da candidatura ' + site.name,
				notification.body
			);
		} catch {
			return { warning: 'Decisão guardada. Repita o envio do e-mail no painel.' };
		}
	return { ok: true };
}
