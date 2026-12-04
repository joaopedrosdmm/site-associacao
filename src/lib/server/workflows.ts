import { eq, inArray } from 'drizzle-orm';
import { error } from '@sveltejs/kit';
import { z } from 'zod';
import { db } from './db';
import { contents, uploads, audit } from './schema';
import { contentSchema, draftSchema, validateKind } from '../validation';
import { admin } from './access';
export const saveSchema = z
	.object({
		id: z.string().optional(),
		kind: z.enum(['news', 'activity', 'provider', 'offer', 'page', 'document']),
		providerId: z.string().optional(),
		content: z.unknown(),
		publish: z.boolean(),
		version: z.number().int().optional(),
		representative: z
			.object({
				name: z.string().trim().max(200),
				number: z.string().trim().max(80),
				confirmed: z.boolean()
			})
			.strict()
			.optional()
	})
	.strict();
export async function saveContent(locals: App.Locals, input: z.infer<typeof saveSchema>) {
	const actor = admin(locals),
		content = (input.publish ? contentSchema : draftSchema).parse(input.content),
		id = input.id ?? crypto.randomUUID();
	if (input.publish) validateKind(input.kind, content);
	await db.transaction(async (tx) => {
		const [old] = input.id
			? await tx.select().from(contents).where(eq(contents.id, id)).for('update')
			: [];
		if (input.id && !old) error(404, 'Conteúdo não encontrado.');
		if (old && input.version !== old.version)
			error(409, 'Este conteúdo foi alterado. Recarrega antes de editar.');
		if (
			old &&
			old.kind !== input.kind &&
			!(['news', 'activity'].includes(old.kind) && ['news', 'activity'].includes(input.kind))
		)
			error(400, 'Não é possível alterar este tipo.');
		const images = [...content.images, ...content.people.map((p) => p.image).filter(Boolean)];
		const files = [...images, ...content.attachments];
		if (files.length) {
			const saved = await tx.select().from(uploads).where(inArray(uploads.id, files));
			if (
				images.some((id) => !saved.some((f) => f.id === id && f.kind === 'image')) ||
				content.attachments.some((id) => !saved.some((f) => f.id === id && f.kind === 'document'))
			)
				error(400, 'Ficheiro inválido.');
		}
		const representative = input.representative ?? old?.representative ?? {};
		if (
			input.publish &&
			input.kind === 'provider' &&
			(!representative.name || !representative.number || !representative.confirmed)
		)
			error(400, 'Confirme o responsável e número de sócio no QuotaGest.');
		if (input.kind === 'offer' && (input.publish || input.providerId || old?.providerId)) {
			const [p] = await tx
				.select()
				.from(contents)
				.where(eq(contents.id, input.providerId ?? old?.providerId ?? ''))
				.for('update'); // MariaDB has no FOR SHARE
			if (
				!p ||
				p.kind !== 'provider' ||
				(input.publish && (!p.published || p.suspended || !p.publishedRepresentativeConfirmed))
			)
				error(400, 'Publique e valide primeiro o negócio.');
		}
		const patch = {
			kind: input.kind,
			providerId: input.providerId ?? old?.providerId ?? null,
			draft: content,
			representative,
			ownerId: actor.id,
			status: input.publish ? 'published' : 'draft',
			version: (old?.version ?? 0) + 1,
			updatedAt: new Date(),
			...(input.publish
				? {
						published: content,
						publishedProviderId: input.providerId ?? old?.providerId ?? null,
						publishedRepresentativeConfirmed:
							input.kind === 'provider' ? !!representative.confirmed : false,
						publishedKind: input.kind,
						suspended: false,
						publishedAt: old?.publishedAt ?? new Date()
					}
				: {})
		};
		if (old) await tx.update(contents).set(patch).where(eq(contents.id, id));
		else await tx.insert(contents).values({ id, slug: id, ...patch });
		await tx.insert(audit).values({
			id: crypto.randomUUID(),
			actor: actor.id,
			action: input.publish ? 'content:publish' : 'content:draft',
			target: id
		});
	});
	return { id };
}
export async function withdrawContent(locals: App.Locals, id: string, version: number) {
	const actor = admin(locals);
	await db.transaction(async (tx) => {
		const [c] = await tx.select().from(contents).where(eq(contents.id, id)).for('update');
		if (!c) error(404);
		if (c.version !== version) error(409, 'A versão mudou. Recarregue.');
		await tx
			.update(contents)
			.set({ suspended: true, status: 'withdrawn', version: c.version + 1, updatedAt: new Date() })
			.where(eq(contents.id, id));
		await tx
			.insert(audit)
			.values({ id: crypto.randomUUID(), actor: actor.id, action: 'content:withdraw', target: id });
	});
}
