import { error, isHttpError } from '@sveltejs/kit';
import { z } from 'zod';
import { and, eq, isNull } from 'drizzle-orm';
import { TOTP, Secret } from 'otpauth';
import { db } from '#lib/server/db.ts';
import { applications, administrators, uploads, stepups, outbox } from '#lib/server/schema.ts';
import { administrator, admin, rateLimit, requestBucket } from '#lib/server/access.ts';
import { unseal } from '#lib/server/crypto.ts';
import { storeFile } from '#lib/server/storage.ts';
import { deliver, privateSubjects } from '#lib/server/mail.ts';
import { reviewApplication, applicationReviewSchema } from '#lib/server/applications.ts';
import { saveContent, saveSchema, withdrawContent } from '#lib/server/workflows.ts';
import { RuleError } from '#lib/validation.ts';
import type { RequestHandler } from './$types';
export const POST: RequestHandler = async ({ params, request, locals, getClientAddress, url }) => {
	if (request.headers.get('origin') !== url.origin) error(403, 'Origem inválida.');
	await rateLimit(requestBucket(locals, getClientAddress()), 150, 60);
	try {
		if (params.operation === 'upload') {
			const actor = admin(locals);
			const form = await request.formData(),
				file = form.get('file'),
				kind = z.enum(['image', 'document', 'proof']).parse(form.get('kind'));
			if (!(file instanceof File)) error(400, 'Ficheiro inválido.');
			const applicationId = kind === 'proof' ? z.string().parse(form.get('applicationId')) : null;
			if (applicationId) {
				const [a] = await db.select().from(applications).where(eq(applications.id, applicationId));
				if (!a || !['payment', 'active'].includes(a.state))
					error(400, 'Candidatura ainda não aprovada.');
			}
			await rateLimit('upload:' + actor.id, 30, 3600);
			const saved = await storeFile(file, kind);
			await db.insert(uploads).values({ ...saved, kind, ownerId: actor.id, applicationId });
			return Response.json({ id: saved.id });
		}
		const text = await request.text();
		if (text.length > 1100000) error(413, 'Pedido demasiado grande.');
		const b = JSON.parse(text);
		// Authorize before validating, so anonymous callers never see field names or rules.
		switch (params.operation) {
			case 'application-review':
				admin(locals);
				return Response.json(await reviewApplication(locals, applicationReviewSchema.parse(b)));
			case 'content-save':
				admin(locals);
				return Response.json(await saveContent(locals, saveSchema.parse(b)));
			case 'content-withdraw':
				admin(locals);
				await withdrawContent(locals, z.string().parse(b.id), z.number().int().parse(b.version));
				return Response.json({ ok: true });
			case 'second-factor': {
				const u = administrator(locals);
				if (!locals.administrator?.enabled || !locals.administrator.totpSecret)
					error(403, 'Administrador sem segundo fator configurado.');
				await rateLimit('totp:' + u.id, 5, 300);
				const token = z
					.string()
					.regex(/^\d{6}$/)
					.parse(b.code);
				const totp = new TOTP({
					secret: Secret.fromBase32(unseal(locals.administrator.totpSecret))
				});
				const delta = totp.validate({ token, window: 1 });
				if (delta === null) error(400, 'Código inválido.');
				const step = Math.floor(Date.now() / 30000) + delta;
				await db.transaction(async (tx) => {
					const [m] = await tx
						.select()
						.from(administrators)
						.where(eq(administrators.userId, u.id))
						.for('update');
					if ((m.lastTotpStep ?? 0) >= step) error(400, 'Código já utilizado. Aguarde o próximo.');
					await tx
						.update(administrators)
						.set({ lastTotpStep: step })
						.where(eq(administrators.userId, u.id));
					await tx
						.insert(stepups)
						.values({ sessionId: locals.session!.id, expiresAt: new Date(Date.now() + 3600000) })
						.onDuplicateKeyUpdate({ set: { expiresAt: new Date(Date.now() + 3600000) } });
				});
				return Response.json({ ok: true });
			}
			case 'mail-retry': {
				admin(locals);
				const [mail] = await db
					.select()
					.from(outbox)
					.where(and(eq(outbox.id, z.string().parse(b.id)), isNull(outbox.sentAt)));
				if (!mail) error(404, 'E-mail indisponível.');
				if (privateSubjects.includes(mail.subject)) error(400, 'Peça um código novo no login.');
				await deliver(mail.id, mail.recipient, mail.subject, mail.body);
				return Response.json({ ok: true });
			}
			default:
				error(404, 'Operação inexistente.');
		}
	} catch (e) {
		if (isHttpError(e)) throw e;
		if (e instanceof z.ZodError)
			return Response.json(
				{
					message: e.issues[0]?.message ?? 'Dados inválidos.',
					fieldErrors: Object.fromEntries(
						e.issues.map((issue) => [issue.path.join('.'), issue.message])
					)
				},
				{ status: 400 }
			);
		if (e instanceof SyntaxError) error(400, 'Dados inválidos.');
		// Do not expose SQL, payloads, e-mail addresses or IDs in logs or errors.
		if (e instanceof RuleError)
			return Response.json({ message: e.message, fieldErrors: e.fieldErrors }, { status: 400 });
		if (
			e instanceof Error &&
			e.cause &&
			typeof e.cause === 'object' &&
			'code' in e.cause &&
			e.cause.code === '23505'
		)
			error(409, 'Já existe um registo com este e-mail ou número. Recarrega e verifica os dados.');
		throw e;
	}
};
