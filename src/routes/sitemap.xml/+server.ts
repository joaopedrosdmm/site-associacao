import { association } from '#lib/association.ts';
import { publicContents } from '#lib/server/content.ts';
export async function GET({ url }) {
	const routes = [
		'',
		'associacao',
		'orgaos-sociais',
		'documentacao',
		'contactos',
		'noticias',
		'plano-de-atividades',
		'mensagem-do-presidente',
		...(association.features.membership ? ['aderir'] : [])
	];
	// Vantagens is hidden from navigation for now, so its pages stay out of the sitemap too.
	for (const c of (await publicContents()).filter(
		(c) => !['page', 'offer', 'provider'].includes(c.kind)
	))
		routes.push('publicacoes/' + c.slug);
	return new Response(
		'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
			routes.map((p) => '<url><loc>' + url.origin + '/' + p + '</loc></url>').join('') +
			'</urlset>',
		{ headers: { 'content-type': 'application/xml' } }
	);
}
