import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import { eq, sql } from 'drizzle-orm';
import { db, pool } from '../src/lib/server/db';
import { contents, uploads } from '../src/lib/server/schema';
import { contentSchema } from '../src/lib/validation';
import {
	welcome,
	board,
	site,
	presidentMessage,
	activityPlan,
	associationImage,
	documents,
	welcomePost
} from '../src/lib/site';
import { storeFile } from '../src/lib/server/storage';
async function asset(path: string, kind: 'image' | 'document') {
	const bytes = await readFile(new URL('../static/' + path, import.meta.url));
	const saved = await storeFile(new File([bytes], path), kind);
	await db.insert(uploads).values({ ...saved, kind });
	return saved.id;
}
async function seed(id: string, slug: string, kind: string, input: unknown) {
	const [exists] = await db.select({ id: contents.id }).from(contents).where(eq(contents.id, id));
	if (exists) return;
	const data = contentSchema.parse(input);
	await db
		.insert(contents)
		.values({
			id,
			slug,
			kind,
			publishedKind: kind,
			draft: data,
			published: data,
			status: 'published',
			publishedAt: new Date('2026-04-11T12:00:00Z')
		})
		// Only an existing id is skipped; INSERT IGNORE would also hide invalid rows.
		.onDuplicateKeyUpdate({ set: { id: sql`id` } });
}
try {
	await seed(welcomePost.id, welcomePost.slug, 'news', { ...welcome, author: site.name });
	const [hasAssociation] = await db
		.select()
		.from(contents)
		.where(eq(contents.id, 'page-associacao'));
	if (!hasAssociation)
		await seed('page-associacao', 'associacao', 'page', {
			...welcome,
			title: 'A Associação',
			images: associationImage ? [await asset(associationImage, 'image')] : []
		});
	await seed('page-presidente', 'mensagem-do-presidente', 'page', presidentMessage);
	await seed('page-plano', 'plano-de-atividades', 'page', activityPlan);
	await seed('page-contactos', 'contactos', 'page', {
		title: 'Estamos por perto.',
		summary: 'Tens uma ideia, uma dúvida ou uma questão sobre o bairro? Fala connosco.',
		businessEmail: site.email,
		businessPhone: site.phone,
		blocks: [
			{
				type: 'paragraph',
				text: 'Envia notícias, propostas de atividades e vantagens locais por e-mail. A direção revê e publica os conteúdos. Após aprovação da candidatura, recebes as instruções de transferência por e-mail.'
			}
		]
	});
	const [hasBoard] = await db.select().from(contents).where(eq(contents.id, 'page-orgaos'));
	if (!hasBoard) {
		const people = [];
		for (const group of board)
			for (const [name, role, photo] of group.people)
				people.push({
					name: String(name),
					role: String(role),
					group: group.group,
					image: photo ? await asset(String(photo), 'image') : ''
				});
		await seed('page-orgaos', 'orgaos-sociais', 'page', {
			title: 'Órgãos Sociais',
			summary: 'Conhece quem representa a associação e dá a cara pelo bairro.',
			blocks: [
				{
					type: 'paragraph',
					text: 'Os órgãos sociais representam a associação e acompanham a vida do bairro.'
				}
			],
			people
		});
	}
	for (const { id, title, category, file } of documents) {
		const [exists] = await db.select().from(contents).where(eq(contents.id, id));
		if (exists) continue;
		await seed(id, id, 'document', {
			title,
			summary: 'Documento original da ' + site.title + '.',
			category,
			year: '2026',
			blocks: [{ type: 'paragraph', text: 'Consulta o documento integral em PDF.' }],
			attachments: [await asset(file, 'document')]
		});
	}
	console.log('Conteúdos institucionais preparados; edições existentes preservadas.');
} finally {
	await pool.end();
}
