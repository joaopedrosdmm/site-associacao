export function GET({ url }) {
	return new Response(
		'User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /area\nDisallow: /api\nDisallow: /login\nDisallow: /media\nSitemap: ' +
			url.origin +
			'/sitemap.xml',
		{ headers: { 'content-type': 'text/plain' } }
	);
}
