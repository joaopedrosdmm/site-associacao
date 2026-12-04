import 'dotenv/config';
import { pool, withMaintenanceLock } from '../src/lib/server/db';
import { contents } from '../src/lib/server/schema';
import { contentSchema } from '../src/lib/validation';

const examples = [
	{
		id: 'demo-associacao',
		slug: 'associacao',
		kind: 'page',
		data: {
			title: 'A nossa associação',
			summary: 'Este é um exemplo fictício para começares o site da tua associação.',
			blocks: [
				{
					type: 'paragraph',
					text: 'Apresenta a história, a missão e as pessoas da tua associação. Substitui este texto antes de publicar.'
				}
			]
		}
	},
	{
		id: 'demo-presidente',
		slug: 'mensagem-do-presidente',
		kind: 'page',
		data: {
			title: 'Mensagem da direção',
			summary: 'Um espaço para a direção falar com os moradores.',
			blocks: [
				{
					type: 'paragraph',
					text: 'Conteúdo fictício. Acrescenta aqui uma mensagem aprovada pela direção.'
				}
			]
		}
	},
	{
		id: 'demo-contactos',
		slug: 'contactos',
		kind: 'page',
		data: {
			title: 'Fala connosco',
			summary: 'Contactos de exemplo: substitui-os pelos contactos públicos da associação.',
			businessEmail: 'geral@example.org',
			businessPhone: '',
			location: 'Morada de exemplo',
			blocks: [
				{
					type: 'paragraph',
					text: 'Esta demonstração não envia e-mails nem contém contactos de pessoas reais.'
				}
			]
		}
	},
	{
		id: 'demo-orgaos',
		slug: 'orgaos-sociais',
		kind: 'page',
		data: {
			title: 'Órgãos sociais',
			summary: 'Adiciona os representantes eleitos e as suas funções, com autorização.',
			blocks: [
				{
					type: 'paragraph',
					text: 'Não incluímos nomes nem fotografias de pessoas nesta demonstração.'
				}
			]
		}
	},
	{
		id: 'demo-boas-vindas',
		slug: 'bem-vindos',
		kind: 'news',
		data: {
			title: 'Bem-vindos ao nosso site',
			summary: 'Uma notícia fictícia para experimentares a publicação de conteúdos.',
			author: 'Associação de exemplo',
			blocks: [
				{
					type: 'paragraph',
					text: 'Partilha notícias, publica atividades e apresenta os projetos da associação. Edita ou elimina este exemplo no painel administrativo.'
				}
			]
		}
	}
];

try {
	if (process.env.NODE_ENV === 'production')
		throw new Error('O seed de demonstração é apenas para desenvolvimento.');
	await withMaintenanceLock(async (tx) => {
		const existing = await tx.select({ id: contents.id }).from(contents).limit(1);
		if (existing.length)
			throw new Error(
				'A base já tem conteúdos. Usa uma base vazia para a demonstração; nada foi alterado.'
			);
		for (const example of examples) {
			const data = contentSchema.parse(example.data);
			await tx.insert(contents).values({
				id: example.id,
				slug: example.slug,
				kind: example.kind,
				publishedKind: example.kind,
				draft: data,
				published: data,
				status: 'published',
				publishedAt: new Date()
			});
		}
	});
	console.log('Cinco conteúdos fictícios preparados, sem pessoas, uploads ou administradores.');
} finally {
	await pool.end();
}
