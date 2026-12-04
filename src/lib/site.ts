import { association } from './association';
// Dados da organização usados nos e-mails e no seed inicial (npm run db:seed). Exemplo fictício:
// substitui tudo antes de publicar. Os dados bancários só aparecem nas instruções de pagamento de quotas.
export const site = {
	// Identity comes from association.ts, so the two files cannot drift apart.
	name: association.name,
	title: association.title,
	email: association.email,
	phone: association.phone,
	iban: 'PT50 0000 0000 0000 0000 0000 0',
	beneficiary: 'Associação Exemplo',
	nif: '500000000'
};
// Pessoas dos órgãos sociais: [nome, cargo, fotografia em static/]. Caminho vazio mostra as iniciais.
export const board = [
	{
		group: 'Direção',
		people: [
			['Ana Exemplo', 'Presidente', ''],
			['Bruno Exemplo', 'Vice-presidente', ''],
			['Carla Exemplo', 'Tesoureira', '']
		]
	},
	{
		group: 'Mesa da Assembleia Geral',
		people: [['Daniel Exemplo', 'Presidente', '']]
	},
	{
		group: 'Conselho Fiscal',
		people: [['Eva Exemplo', 'Presidente', '']]
	}
];
export const welcome = {
	title: 'Bem-vindos ao novo site.',
	summary: 'Uma primeira notícia de exemplo para mostrares como apresentas a tua organização.',
	blocks: [
		{
			type: 'paragraph' as const,
			text: 'Conta aqui como nasceu a organização, o que defende e como as pessoas podem participar.'
		}
	]
};

const paragraphs = (texts: string[]) => texts.map((text) => ({ type: 'paragraph' as const, text }));

export const presidentMessage = {
	title: 'Mensagem da Direção',
	summary: 'Um espaço para a direção falar diretamente com quem visita o site.',
	blocks: paragraphs([
		'Escreve aqui uma mensagem curta: porque existe a organização, o que já conseguiu e o que vem a seguir.',
		'Assina com o nome e o cargo de quem escreve.'
	])
};

const section = (title: string, items: string[]) => [
	{ type: 'heading' as const, text: title },
	...items.map((text) => ({ type: 'bullet' as const, text }))
];

/** Plano de atividades em áreas; cada título começa uma área na página do plano. */
export const activityPlan = {
	title: 'Plano de Atividades',
	summary: 'As nossas propostas para este ano.',
	blocks: [
		...section('Relação institucional', ['Reunir com as entidades locais responsáveis']),
		...section('Intervenção no território', [
			'Levantamento dos problemas apontados por quem cá vive'
		]),
		...section('Vida associativa', [
			'Assembleia geral aberta',
			'Comunicação regular nas redes sociais'
		])
	]
};
// Primeira notícia do seed; manter o id evita duplicá-la em bases já preparadas.
export const welcomePost = { id: 'boas-vindas', slug: 'bem-vindos' };
// Ficheiros em static/ usados pelo seed inicial; vazio não cria imagem nem documentos.
export const associationImage = '';
export const documents: { id: string; title: string; category: string; file: string }[] = [];
