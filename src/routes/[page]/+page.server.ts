import { association } from '#lib/association.ts';
import { error } from '@sveltejs/kit';
import { publicContents } from '#lib/server/content.ts';
import { newsListing } from '#lib/listing.ts';
const titles: Record<string, string> = {
	associacao: 'A Associação',
	'orgaos-sociais': 'Órgãos Sociais',
	'mensagem-do-presidente': 'Mensagem do Presidente',
	'plano-de-atividades': 'Plano de Atividades',
	documentacao: 'Documentação',
	contactos: 'Contactos',
	privacidade: 'Privacidade',
	vantagens: 'Vantagens Locais',
	noticias: 'Notícias e Atividades'
};
export async function load({ params, url }) {
	if (
		!Object.hasOwn(titles, params.page) ||
		(params.page === 'vantagens' && !association.features.partners)
	)
		error(404);
	const items = await publicContents();
	const { type, kind, shown } = newsListing(url.searchParams);
	const news = items.filter((i) =>
		kind ? i.kind === kind : ['news', 'activity'].includes(i.kind)
	);
	return {
		type,
		shown,
		total: params.page === 'noticias' ? news.length : 0,
		page: params.page,
		title: titles[params.page],
		institution: items.find((i) => i.kind === 'page' && i.slug === params.page) ?? null,
		items: items.filter((i) =>
			params.page === 'noticias'
				? news.slice(0, shown).includes(i)
				: params.page === 'vantagens'
					? ['provider', 'offer'].includes(i.kind)
					: params.page === 'plano-de-atividades'
						? i.kind === 'document' && i.content.category === 'Plano de Atividades'
						: params.page === 'documentacao'
							? i.kind === 'document'
							: false
		)
	};
}
