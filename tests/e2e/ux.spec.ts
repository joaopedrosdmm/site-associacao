import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { eq, desc, inArray } from 'drizzle-orm';
import { contents, uploads, audit } from '../../src/lib/server/schema';
import sharp from 'sharp';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { article } from '../fixtures';
import { adminFixture } from './admin';
const { db, run, id, login } = adminFixture('ux', 'Administrador UX');

test('keyboard focus follows mobile navigation; the join page links to QuotaGest', async ({
	page
}) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/');
	await page.getByRole('button', { name: 'Abrir menu' }).click();
	await page.getByRole('button', { name: 'Fechar menu' }).press('Tab');
	await expect(page.getByRole('button', { name: 'Sobre Nós' })).toBeFocused();
	await page.keyboard.press('Enter');
	await page.keyboard.press('Tab');
	await page.keyboard.press('Escape');
	await expect(page.getByRole('button', { name: 'Sobre Nós' })).toBeFocused();
	await page.keyboard.press('Escape');
	await expect(page.getByRole('button', { name: 'Abrir menu' })).toBeFocused();
	await page.goto('/aderir');
	await page.getByRole('link', { name: /Inscrever-me na associação/ }).focus();
	await expect(page.getByRole('link', { name: /Inscrever-me na associação/ })).toBeFocused();
	expect(
		(await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations
	).toEqual([]);
});
test('past activities are marked as already held on cards and articles; news are not', async ({
	page
}) => {
	const past = `ux-past-${run}`,
		future = `ux-future-${run}`,
		news = `ux-news-${run}`;
	const content = (title: string, starts = '') => ({
		...article,
		title,
		starts,
		ends: '',
		location: starts ? 'Bairro Exemplo' : '',
		images: [],
		attachments: []
	});
	const rows = [
		[past, 'activity', content('Atividade passada ' + run, '2026-05-23')],
		[future, 'activity', content('Atividade futura ' + run, '2099-01-01')],
		[news, 'news', content('Notícia ' + run, '2026-05-23')]
	] as const;
	await db.insert(contents).values(
		rows.map(([slug, kind, published]) => ({
			id: slug,
			slug,
			kind,
			publishedKind: kind,
			status: 'published',
			draft: published,
			published,
			publishedAt: new Date()
		}))
	);
	try {
		await page.goto('/noticias');
		const card = (title: string) => page.locator('.card').filter({ hasText: title });
		await expect(card('Atividade passada ' + run)).toContainText('Já realizada');
		// Assert presence first so the negative checks cannot pass on a missing element.
		await expect(card('Atividade futura ' + run)).toContainText('1 de janeiro de 2099');
		await expect(card('Notícia ' + run)).toBeVisible();
		await expect(card('Atividade futura ' + run)).not.toContainText('Já realizada');
		await expect(card('Notícia ' + run)).not.toContainText('Já realizada');
		await page.goto('/publicacoes/' + past);
		await expect(page.locator('.notice').first()).toContainText('Já realizada');
		await page.goto('/publicacoes/' + future);
		await expect(page.locator('.notice').first()).toContainText('Atividade:');
		await expect(page.locator('.notice').first()).not.toContainText('Já realizada');
		await page.goto('/publicacoes/' + news);
		await expect(page.getByRole('heading', { name: 'Notícia ' + run })).toBeVisible();
		await expect(page.locator('main')).not.toContainText('Já realizada');
	} finally {
		await db.delete(contents).where(inArray(contents.id, [past, future, news]));
	}
});
test('editor protects dirty fields, saves partial drafts and handles leave failure', async ({
	page
}) => {
	await login(page);
	await page.getByRole('link', { name: 'Criar notícia', exact: true }).click();
	const title = `UX rascunho ${run}`;
	await page.getByLabel('Título / nome comercial').fill(title);
	await page.getByRole('link', { name: '← Dashboard' }).click();
	const dialog = page.getByRole('dialog');
	await expect(dialog).toBeVisible();
	await dialog.getByRole('button', { name: 'Continuar a editar' }).click();
	await expect(page.getByRole('link', { name: '← Dashboard' })).toBeFocused();
	await expect(page.getByLabel('Título / nome comercial')).toHaveValue(title);
	await page.route('**/api/content-save', (route) =>
		route.fulfill({
			status: 409,
			contentType: 'application/json',
			body: JSON.stringify({ message: 'Conflito de teste: conteúdo alterado.' })
		})
	);
	await page.getByRole('link', { name: '← Dashboard' }).click();
	await dialog.getByRole('button', { name: 'Guardar rascunho e sair' }).click();
	await expect(page.getByRole('alert')).toBeFocused();
	await expect(page.getByLabel('Título / nome comercial')).toHaveValue(title);
	await page.unroute('**/api/content-save');
	await page.route('**/api/content-save', (route) => route.abort('failed'));
	await page.getByRole('link', { name: '← Dashboard' }).click();
	await dialog.getByRole('button', { name: 'Guardar rascunho e sair' }).click();
	await expect(page.getByRole('alert')).toBeFocused();
	await expect(page.getByLabel('Título / nome comercial')).toHaveValue(title);
	await page.unroute('**/api/content-save');
	let warned = false;
	page.once('dialog', async (d) => {
		warned = d.type() === 'beforeunload';
		await d.dismiss();
	});
	await page.reload({ timeout: 5000 }).catch(() => {});
	expect(warned).toBe(true);
	await expect(page.getByLabel('Título / nome comercial')).toHaveValue(title);
	await page.getByRole('link', { name: '← Dashboard' }).click();
	await dialog.getByRole('button', { name: 'Guardar rascunho e sair' }).click();
	await expect(page).toHaveURL(/\/admin(?:\?.*)?$/);
	const [saved] = await db
		.select()
		.from(contents)
		.where(eq(contents.ownerId, id))
		.orderBy(desc(contents.updatedAt));
	expect(saved.draft.title).toBe(title);
	expect(saved.published).toBeNull();
	await page.getByRole('link', { name: 'Criar notícia', exact: true }).click();
	await page.getByLabel('Título / nome comercial').fill('Descartar apenas este texto');
	await page.getByRole('link', { name: '← Dashboard' }).click();
	await dialog.getByRole('button', { name: 'Descartar alterações' }).click();
	await expect(page).toHaveURL(/\/admin(?:\?.*)?$/);
});
test('publication date error is focused and visible on mobile', async ({ page }) => {
	await login(page);
	await page.setViewportSize({ width: 390, height: 844 });
	await page.getByRole('link', { name: 'Criar atividade', exact: true }).click();
	await page.getByLabel('Resumo', { exact: true }).fill('Atividade de teste no bairro.');
	await page
		.getByLabel('Texto do bloco 1', { exact: true })
		.fill('Texto completo para testar a publicação.');
	await page.getByLabel('Local / zona ou morada').fill('Bairro Exemplo');
	await page.getByLabel('Data de início', { exact: true }).fill('2026-12-20');
	await page.getByLabel('Data de fim').fill('2026-12-19');
	await page.getByRole('button', { name: 'Publicar', exact: true }).click();
	await expect(page.getByRole('alert')).toBeFocused();
	const box = await page.getByRole('alert').boundingBox();
	expect(box!.y).toBeGreaterThanOrEqual(0);
	expect(box!.y + box!.height).toBeLessThanOrEqual(844);
	await expect(page.getByLabel('Data de fim')).toHaveAttribute('aria-invalid', 'true');
	await expect(page.getByLabel('Texto do bloco 1', { exact: true })).toHaveValue(
		'Texto completo para testar a publicação.'
	);
});

test('admin header preserves focus and file navigation requires a decision', async ({ page }) => {
	await login(page);
	await page.getByRole('link', { name: 'Criar notícia', exact: true }).click();
	await page.setViewportSize({ width: 390, height: 844 });
	const title = `Saída PDF ${run}`;
	await page.getByLabel('Título / nome comercial').fill(title);
	const siteLink = page.getByRole('link', { name: 'Ver site', exact: true });
	await siteLink.click();
	const dialog = page.getByRole('dialog');
	await expect(dialog).toBeVisible();
	await dialog.getByRole('button', { name: 'Continuar a editar' }).click();
	await expect(siteLink).toBeFocused();
	await page.getByLabel('Adicionar PDF').setInputFiles({
		name: 'regulamento.pdf',
		mimeType: 'application/pdf',
		buffer: Buffer.from(
			'%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n'
		)
	});
	const pdf = page.getByRole('link', { name: 'PDF 1', exact: true });
	await expect(pdf).toBeVisible();
	await page.getByLabel('Nome público do PDF 1').fill('Regulamento para consulta');
	const destination = (await pdf.getAttribute('href'))!;
	let requests = 0;
	await page.route('**' + destination, async (route) => {
		requests++;
		await route.fulfill({ contentType: 'text/html', body: '<h1>Documento simulado</h1>' });
	});
	await pdf.click();
	await dialog.getByRole('button', { name: 'Continuar a editar' }).click();
	expect(requests).toBe(0);
	await expect(pdf).toBeFocused();
	await pdf.click();
	await dialog.getByRole('button', { name: 'Guardar rascunho e sair' }).click();
	await expect(page.getByRole('heading', { name: 'Documento simulado' })).toBeVisible();
	const saved = await db.select().from(contents).where(eq(contents.ownerId, id));
	const item = saved.find((item) => item.draft.title === title)!;
	expect(item.draft.attachmentNames?.[item.draft.attachments[0]]).toBe('Regulamento para consulta');
	await page.goto('/admin/editor?id=' + item.id);
	await page.getByLabel('Título / nome comercial').fill('Descartar antes de sair');
	await page.getByRole('link', { name: 'Sair', exact: true }).click();
	await dialog.getByRole('button', { name: 'Continuar a editar' }).click();
	await expect(page.getByRole('link', { name: 'Sair', exact: true })).toBeFocused();
	await page.getByRole('link', { name: 'Sair', exact: true }).click();
	await dialog.getByRole('button', { name: 'Descartar alterações' }).click();
	await expect(page).toHaveURL(/\/admin\/login$/);
});

test('dashboard filters stay private and section survives editing across screen sizes', async ({
	page
}) => {
	const title = `UX filtro ${run}`;
	await db.insert(contents).values({
		id: crypto.randomUUID(),
		slug: 'ux-filtro-' + run,
		kind: 'news',
		ownerId: id,
		draft: { ...article, title }
	});
	await login(page);
	await page.getByRole('button', { name: 'Candidaturas', exact: true }).click();
	await page.getByLabel('Pesquisar candidaturas').fill('private-search@example.test');
	await page.getByLabel('Estado da candidatura').selectOption('review');
	await expect(page.getByText('Nenhuma candidatura nesta seleção.')).toBeVisible();
	expect(page.url()).not.toContain('private-search');
	await page.getByRole('button', { name: 'Limpar filtros', exact: true }).click();
	await expect(page.locator('details[open]')).toHaveCount(0);
	await page.getByRole('button', { name: 'Notícias e atividades', exact: true }).click();
	await page.getByLabel('Pesquisar conteúdos').fill(title);
	await page.getByLabel('Estado do conteúdo').selectOption('draft');
	await expect(page.locator('.admin-row')).toHaveCount(1);
	await page.getByRole('link', { name: 'Editar', exact: true }).click();
	await page.getByRole('link', { name: '← Dashboard' }).click();
	await expect(
		page.getByRole('button', { name: 'Notícias e atividades', exact: true })
	).toHaveAttribute('aria-current', 'page');
	await expect(page.locator('footer')).toHaveCount(0);
	await expect(page.getByRole('link', { name: 'Torna-te sócio' })).toHaveCount(0);
	for (const width of [320, 390, 768, 1024, 1440]) {
		await page.setViewportSize({ width, height: 900 });
		expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
			true
		);
		expect(
			(await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations
		).toEqual([]);
	}
	await page.setViewportSize({ width: 390, height: 844 });
	await page.getByRole('button', { name: /Secções ·/ }).click();
	await page.getByRole('button', { name: 'Candidaturas', exact: true }).click();
	await expect(page.getByLabel('Pesquisar candidaturas')).toBeVisible();
});
test('join page keeps the QuotaGest button near the top on mobile and contact links show the address', async ({
	page
}) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/aderir');
	const next = page.getByRole('link', { name: /Inscrever-me na associação/ });
	await expect(next).toBeVisible();
	expect(
		await next.evaluate((button) => button.getBoundingClientRect().top + window.scrollY)
	).toBeLessThanOrEqual(1200);
	const summary = page.getByRole('region', { name: 'Resumo do pagamento' }).locator('details');
	await expect(summary).not.toHaveAttribute('open');
	await expect(summary.locator('summary')).toContainText('1.ª transferência');
	for (const [path, text] of [
		['/', 'Tens uma notícia ou atividade'],
		['/noticias', 'Queres partilhar uma notícia ou atividade']
	]) {
		await page.goto(path);
		const link = page.locator('p, div', { hasText: text }).last().getByRole('link');
		const href = await link.getAttribute('href');
		expect(href).toMatch(/^mailto:.+@.+/);
		await expect(link).toHaveText(href!.replace('mailto:', ''));
	}
	await page.setViewportSize({ width: 1280, height: 900 });
	await page.goto('/aderir');
	await page.waitForFunction(
		() => document.querySelector('.cost-summary details')?.hasAttribute('open') ?? false
	);
	await expect(
		page.getByRole('region', { name: 'Resumo do pagamento' }).locator('details')
	).toHaveAttribute('open');
});
test('navigation marks the current page, closes the submenu and works before scripts run', async ({
	page,
	browser
}) => {
	await page.setViewportSize({ width: 1440, height: 900 });
	await page.goto('/orgaos-sociais');
	const about = page.getByRole('button', { name: 'Sobre Nós' });
	await expect(about).toBeEnabled();
	await expect(about).toHaveAttribute('aria-current', 'true');
	await about.press('Enter');
	await expect(
		page.locator('#about-links').getByRole('link', { name: 'Órgãos Sociais' })
	).toHaveAttribute('aria-current', 'page');
	// A click on non-focusable content leaves focus nowhere: only the outside-click check closes it.
	await page.locator('.footer-tagline').click();
	await expect(page.locator('#about-links')).toHaveCount(0);
	await about.press('Enter');
	await about.press('Tab');
	await page.keyboard.press('Shift+Tab');
	await page.keyboard.press('Shift+Tab');
	await expect(page.locator('#about-links')).toHaveCount(0);
	await page.goto('/noticias');
	await expect(
		page.getByRole('navigation', { name: 'Navegação principal' }).getByRole('link', {
			name: 'Notícias e Atividades'
		})
	).toHaveAttribute('aria-current', 'page');
	const footerLinks = page.locator('footer').locator('div', { hasText: 'Sobre Nós' }).last();
	await expect(footerLinks.getByRole('heading', { level: 2, name: 'Sobre Nós' })).toBeVisible();
	const heights = await footerLinks
		.getByRole('link')
		.evaluateAll((links) => links.map((link) => link.getBoundingClientRect().height));
	expect(heights).toHaveLength(5);
	for (const height of heights) expect(height).toBeGreaterThanOrEqual(24);
	expect(await page.locator('.card-art').count()).toBeGreaterThan(0);
	await expect(page.getByRole('link', { name: /O BAIRRO SOMOS NÓS/ })).toHaveCount(0);
	const noScript = await browser.newContext({
		javaScriptEnabled: false,
		viewport: { width: 390, height: 844 }
	});
	const plain = await noScript.newPage();
	await plain.goto('/');
	await expect(plain.getByRole('link', { name: /^Menu/ })).toHaveAttribute('href', '#footer-nav');
	await expect(plain.locator('#footer-nav')).toHaveCount(1);
	await noScript.close();
	const missing = await page.goto('/pagina-que-nao-existe');
	expect(missing?.status()).toBe(404);
	await expect(page.getByText('Error: 404')).toHaveCount(0);
	for (const width of [390, 1440]) {
		await page.setViewportSize({ width, height: 900 });
		for (const path of ['/', '/noticias', '/documentacao', '/orgaos-sociais']) {
			await page.goto(path);
			const ids = (
				await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'best-practice']).analyze()
			).violations.map((v) => v.id);
			expect(ids).not.toContain('scrollable-region-focusable');
			expect(ids).not.toContain('heading-order');
		}
	}
});
test('news filter and paging use their own items, with and without scripts', async ({
	page,
	browser
}) => {
	const ids = Array.from({ length: 13 }, (_, i) => `ux-list-${run}-${i}`);
	const item = (i: number) => ({
		...article,
		title: `Lista ${run} ${i}`,
		starts: i === 0 ? '2099-01-01' : '',
		ends: '',
		location: i === 0 ? 'Bairro Exemplo' : '',
		images: [],
		attachments: []
	});
	await db.insert(contents).values(
		ids.map((id, i) => ({
			id,
			slug: id,
			kind: i === 0 ? 'activity' : 'news',
			publishedKind: i === 0 ? 'activity' : 'news',
			status: 'published',
			draft: item(i),
			published: item(i),
			publishedAt: new Date(Date.now() + 60_000 - i * 1000)
		}))
	);
	try {
		await page.goto('/noticias');
		const types = page.getByRole('group', { name: 'Tipo de publicação' });
		await types.getByRole('link', { name: 'Atividades' }).click();
		await expect(page).toHaveURL(/\?tipo=atividades$/);
		await expect(types.getByRole('link', { name: 'Atividades' })).toHaveAttribute(
			'aria-current',
			'page'
		);
		await expect(page.locator('.card').filter({ hasText: `Lista ${run} 0` })).toBeVisible();
		expect(new Set(await page.locator('a.content-card .tag').allTextContents())).toEqual(
			new Set(['Atividade'])
		);
		await page.goto('/noticias?tipo=constructor');
		await expect(types.getByRole('link', { name: 'Todas' })).toHaveAttribute(
			'aria-current',
			'page'
		);
		await page.goto('/noticias');
		const cards = page.locator('a.content-card');
		await expect(cards).toHaveCount(12);
		await page.getByRole('link', { name: 'Mostrar mais' }).click();
		await expect(page).toHaveURL(/n=24#mais$/);
		await expect(page.locator('#mais')).toBeFocused();
		await expect(page.locator('#mais')).toContainText(`Lista ${run} 12`);
		const context = await browser.newContext({ javaScriptEnabled: false });
		const plain = await context.newPage();
		await plain.goto('/noticias');
		await expect(plain.locator('a.content-card')).toHaveCount(12);
		await plain.getByRole('link', { name: 'Mostrar mais' }).click();
		await expect(plain).toHaveURL(/n=24#mais$/);
		expect(await plain.locator('a.content-card').count()).toBeGreaterThan(12);
		await context.close();
	} finally {
		await db.delete(contents).where(inArray(contents.id, ids));
	}
});
test('cards use resized images and every page keeps text at 11 px or more', async ({
	page,
	request
}) => {
	// The e2e server serves local files from LOCAL_STORAGE_DIR; store one public image there.
	const imageId = crypto.randomUUID(),
		key = 'image/' + imageId,
		slug = `ux-image-${run}`;
	const bytes = await sharp({
		create: { width: 1600, height: 1600, channels: 3, background: '#2f6f5e' }
	})
		.webp()
		.toBuffer();
	const docId = crypto.randomUUID(),
		docKey = 'document/' + docId,
		docSlug = `ux-doc-${run}`;
	const pdf = Buffer.from('%PDF-1.4\n%%EOF\n');
	const dir = process.env.LOCAL_STORAGE_DIR!;
	const file = resolve(dir, key),
		docFile = resolve(dir, docKey);
	const published = {
		...article,
		title: 'Notícia com imagem ' + run,
		images: [imageId],
		attachments: []
	};
	const documentContent = {
		...article,
		title: 'Documento ' + run,
		category: 'Regulamentos',
		year: '2026',
		images: [],
		attachments: [docId]
	};
	try {
		await mkdir(resolve(dir, 'image'), { recursive: true });
		await mkdir(resolve(dir, 'document'), { recursive: true });
		await writeFile(file, bytes);
		await writeFile(docFile, pdf);
		await db.insert(uploads).values([
			{ id: imageId, key, kind: 'image', mime: 'image/webp', size: bytes.length },
			{ id: docId, key: docKey, kind: 'document', mime: 'application/pdf', size: pdf.length }
		]);
		await db.insert(contents).values([
			{
				id: slug,
				slug,
				kind: 'news',
				publishedKind: 'news',
				status: 'published',
				draft: published,
				published,
				publishedAt: new Date()
			},
			{
				id: docSlug,
				slug: docSlug,
				kind: 'document',
				publishedKind: 'document',
				status: 'published',
				draft: documentContent,
				published: documentContent,
				publishedAt: new Date()
			}
		]);
		await page.goto('/noticias');
		const img = page
			.locator('.card')
			.filter({ hasText: 'Notícia com imagem ' + run })
			.locator('img');
		expect(await img.getAttribute('srcset')).toBe(
			`/media/${imageId}?w=480 480w, /media/${imageId}?w=720 720w, /media/${imageId}?w=960 960w`
		);
		const original = await (await request.get('/media/' + imageId)).body();
		const small = await request.get(`/media/${imageId}?w=480`);
		expect(small.headers()['content-type']).toBe('image/webp');
		expect((await sharp(await small.body()).metadata()).width).toBe(480);
		expect(small.headers()['cache-control']).toBe('private, no-store');
		expect(await (await request.get(`/media/${imageId}?w=123`)).body()).toEqual(original);
		// Documents are never resized, whatever the width asked for.
		const doc = await request.get(`/media/${docId}?w=480`);
		expect(doc.headers()['content-type']).toBe('application/pdf');
		expect(Buffer.from(await doc.body())).toEqual(pdf);
		for (const width of [320, 390, 768, 1024, 1440]) {
			await page.setViewportSize({ width, height: 900 });
			for (const path of ['/', '/noticias', '/aderir', '/orgaos-sociais', '/documentacao']) {
				await page.goto(path);
				const smallest = await page.evaluate(() =>
					Math.min(
						...[...document.querySelectorAll('body *')]
							.filter(
								(el) =>
									el.getClientRects().length &&
									[...el.childNodes].some((n) => n.nodeType === 3 && n.textContent?.trim())
							)
							.map((el) => parseFloat(getComputedStyle(el).fontSize))
					)
				);
				expect(smallest, `${path} at ${width}px`).toBeGreaterThanOrEqual(11);
			}
		}
	} finally {
		await db.delete(contents).where(inArray(contents.id, [slug, docSlug]));
		await db.delete(uploads).where(inArray(uploads.id, [imageId, docId]));
		await rm(file, { force: true });
		await rm(docFile, { force: true });
	}
});
test('admin login fits small screens and long admin lists load 25 at a time', async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 700 });
	await page.goto('/admin/login');
	expect(
		await page
			.locator('h1')
			.evaluate(
				(h) => h.scrollWidth <= h.clientWidth && h.getBoundingClientRect().right <= innerWidth
			)
	).toBe(true);
	await page.setViewportSize({ width: 1280, height: 900 });
	await login(page);
	// Enough audit rows of this run's own, so paging never depends on earlier runs.
	const auditIds = Array.from({ length: 60 }, (_, i) => `ux-audit-${run}-${i}`);
	await db.insert(audit).values(
		auditIds.map((auditId) => ({
			id: auditId,
			actor: id,
			action: 'content:draft',
			target: auditId
		}))
	);
	// Likewise for the news list, so a fresh associacao_e2e still has more than 50 items.
	const newsIds = Array.from({ length: 60 }, (_, i) => `ux-paging-${run}-${i}`);
	const newsItem = { ...article, title: 'Notícia de paginação ' + run };
	await db.insert(contents).values(
		newsIds.map((newsId) => ({
			id: newsId,
			slug: newsId,
			kind: 'news',
			publishedKind: 'news',
			status: 'published',
			draft: newsItem,
			published: newsItem,
			publishedAt: new Date()
		}))
	);
	try {
		await page.reload();
		// A click before hydration is lost on a slow dev server (as in CI), so retry until the tab opens.
		const auditTab = page.getByRole('button', { name: 'Auditoria', exact: true });
		await expect(async () => {
			await auditTab.click();
			await expect(auditTab).toHaveAttribute('aria-current', 'page', { timeout: 1000 });
		}).toPass({ timeout: 15000 });
		await expect(page.locator('p.more')).toContainText(
			/A\s+mostrar\s+25\s+dos\s+\d+\s+mais\s+recentes\./
		);
		await page.getByRole('button', { name: 'Mostrar mais' }).click();
		await expect(page.locator('p.more')).toContainText(
			/A\s+mostrar\s+50\s+dos\s+\d+\s+mais\s+recentes\./
		);
		await expect(page.locator('[data-row]').nth(25)).toBeFocused();
		await page.getByRole('button', { name: 'E-mails', exact: true }).click();
		await page.getByRole('button', { name: 'Auditoria', exact: true }).click();
		await expect(page.locator('p.more')).toContainText(
			/A\s+mostrar\s+25\s+dos\s+\d+\s+mais\s+recentes\./
		);
		// A filter change also starts the count again.
		await page.getByRole('button', { name: 'Notícias e atividades', exact: true }).click();
		await page.getByRole('button', { name: 'Mostrar mais' }).click();
		await expect(page.locator('p.more')).toContainText(/A\s+mostrar\s+50\s+de\s+\d+\./);
		await page.getByLabel('Estado do conteúdo').selectOption('');
		await page.getByLabel('Pesquisar conteúdos').fill(' ');
		await expect(page.locator('p.more')).toContainText(/A\s+mostrar\s+25\s+de\s+\d+\./);
	} finally {
		await db.delete(audit).where(inArray(audit.id, auditIds));
		await db.delete(contents).where(inArray(contents.id, newsIds));
	}
});
