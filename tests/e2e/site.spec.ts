import { test, expect } from '@playwright/test';
import { applicationRef, calendarDate } from '../../src/lib/presentation';
import { association } from '../../src/lib/association';
import { redirects } from '../../src/lib/server/redirects';
import AxeBuilder from '@axe-core/playwright';
import { eq, desc, sql } from 'drizzle-orm';
import { user, outbox, contents, applications } from '../../src/lib/server/schema';
import { euro, firstPeriod, lisbonMonth } from '../../src/lib/validation';
import { article, application } from '../fixtures';
import { adminFixture } from './admin';
// The first transfer covers the rest of the calendar cycle after the approval month.
const approval = lisbonMonth(new Date());
const annual = firstPeriod(approval, 'anual').months;
const semester = firstPeriod(approval, 'semestral').months;
const eur = (value: number) => euro(Math.round(value * 100));
const { db, run, id, login } = adminFixture('admin', 'Admin privado'),
	candidate = `candidate-${run}@example.test`;

test('public navbar, filters, accessibility, mobile and removed routes', async ({ page }) => {
	await page.goto('/');
	await expect(
		page.locator('a[href^="/admin"],a[href="/area"],a[href^="/area/"],a[href^="/login"]')
	).toHaveCount(0);
	await page.getByRole('button', { name: 'Sobre Nós' }).click();
	await expect(
		page.locator('#about-links').getByRole('link', { name: 'Mensagem do Presidente', exact: true })
	).toBeVisible();
	await page.getByRole('button', { name: 'Sobre Nós' }).press('Tab');
	await page.getByRole('link', { name: 'A Associação', exact: true }).first().press('Escape');
	await expect(page.getByRole('button', { name: 'Sobre Nós' })).toBeFocused();
	await expect(page.locator('#about-links')).toHaveCount(0);
	await page.getByRole('button', { name: 'Sobre Nós' }).press('Enter');
	await page
		.locator('#about-links')
		.getByRole('link', { name: 'Plano de Atividades', exact: true })
		.click();
	await expect(page).toHaveURL(/plano-de-atividades/);
	for (const path of [
		'/associacao',
		'/orgaos-sociais',
		'/mensagem-do-presidente',
		'/documentacao',
		'/contactos',
		'/noticias',
		'/vantagens'
	]) {
		const response = await page.goto(path);
		expect(response?.status()).toBe(200);
		expect(response?.headers()['x-robots-tag']).toBeUndefined();
		await expect(page.locator('h1')).toHaveCount(1);
	}
	await page.goto('/noticias');
	await expect(
		page.getByRole('group', { name: 'Tipo de publicação' }).getByRole('link', { name: 'Todas' })
	).toHaveAttribute('aria-current', 'page');
	expect(
		(await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations
	).toEqual([]);
	for (const path of ['/login', '/area', '/area/editor'])
		expect((await page.request.get(path)).status()).toBe(404);
	await page.goto('/area');
	await expect(
		page.locator('a[href="/area"],a[href^="/area/"],a[href^="/login"],a[href^="/admin"]')
	).toHaveCount(0);
	// Old addresses of a previous site, when the installation configures any, answer with a 301.
	const [oldPath, newPath] = Object.entries(redirects)[0] ?? [];
	if (oldPath) {
		expect((await page.request.get(oldPath, { maxRedirects: 0 })).status()).toBe(301);
		await page.goto(oldPath);
		expect(new URL(page.url()).pathname).toBe(newPath);
	}
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto('/');
	await page.getByRole('button', { name: 'Abrir menu' }).click();
	await page.getByRole('button', { name: 'Sobre Nós' }).click();
	await expect(
		page.getByRole('link', { name: 'Órgãos Sociais', exact: true }).first()
	).toBeVisible();
	expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
	const menuBoxes = await page.locator('#about-links a').evaluateAll((links) =>
		links.map((link) => {
			const r = link.getBoundingClientRect();
			return { top: r.top, bottom: r.bottom, height: r.height };
		})
	);
	expect(menuBoxes).toHaveLength(5);
	for (let i = 0; i < menuBoxes.length; i++) {
		expect(menuBoxes[i].height).toBeGreaterThanOrEqual(44);
		if (i) expect(menuBoxes[i].top).toBeGreaterThanOrEqual(menuBoxes[i - 1].bottom);
	}
	await page.locator('header').getByRole('link', { name: 'Torna-te sócio' }).click();
	await expect(page).toHaveURL(/\/aderir$/);
	await expect(page.getByRole('button', { name: 'Abrir menu' })).toBeVisible();
	await expect(page.locator('#about-links')).toHaveCount(0);
	await page.getByRole('button', { name: 'Saber mais sobre a doação', exact: true }).click();
	await page.getByRole('spinbutton', { name: 'Doação em euros' }).fill('5');
	expect(
		(await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations
	).toEqual([]);
});
test('membership fees remain fixed while a one-time donation updates the first transfer', async ({
	page
}) => {
	await page.goto('/aderir');
	const donation = page.getByRole('spinbutton', { name: 'Doação em euros' });
	const summary = page.getByRole('region', { name: 'Resumo do pagamento' });
	const fee = summary.locator('dl > div').filter({ hasText: 'Quota de sócio' });
	const extra = summary.locator('dl > div').filter({ hasText: 'Doação opcional' });
	const joining = summary.locator('dl > div').filter({ hasText: 'Joia de inscrição' });
	const total = summary.locator('.total strong');
	await expect(donation).toBeHidden();
	await expect(total).toHaveText(eur(annual + 10));
	// The controls are disabled until the page has hydrated.
	await expect(
		page.getByRole('button', { name: 'Saber mais sobre a doação', exact: true })
	).toBeEnabled();
	await page.getByRole('button', { name: 'Saber mais sobre a doação', exact: true }).press('Enter');
	await expect(donation).toHaveValue('0');
	await expect(page.getByRole('button', { name: 'Diminuir doação' })).toBeDisabled();
	await expect(fee.locator('dd')).toHaveText(eur(annual));
	await expect(extra.locator('dd')).toHaveText('0,00 €');
	await expect(joining.locator('dd')).toHaveText('10,00 €');
	await expect(total).toHaveText(eur(annual + 10));
	await expect(summary).toContainText('confirmados pela direção após aprovação');
	await page.getByRole('radio', { name: 'Semestral' }).check();
	await expect(summary).toContainText('a 1.ª quota cobre');
	await expect(fee.locator('dd')).toHaveText(eur(semester));
	await expect(total).toHaveText(eur(semester + 10));
	await page.getByRole('button', { name: '5 €', exact: true }).click();
	// The donation is paid once, whatever the period: it is not multiplied by the months.
	await expect(extra.locator('dd')).toHaveText(eur(5));
	await expect(total).toHaveText(eur(semester + 10 + 5));
	await expect(summary).toContainText('Depois, só a quota: ' + eur(6));
	await page.getByRole('radio', { name: 'Anual' }).check();
	await expect(fee.locator('dd')).toHaveText(eur(annual));
	await expect(extra.locator('dd')).toHaveText(eur(5));
	await expect(total).toHaveText(eur(annual + 10 + 5));
	await expect(summary).toContainText('Depois, só a quota: ' + eur(12));
	await page.getByRole('button', { name: 'Ocultar opções de doação', exact: true }).click();
	await expect(donation).toBeHidden();
	await expect(total).toHaveText(eur(annual + 10 + 5));
	await page.getByRole('button', { name: 'Saber mais sobre a doação', exact: true }).press('Space');
	await expect(donation).toHaveValue('5');
	await donation.fill('2.50');
	await expect(extra.locator('dd')).toHaveText(eur(2.5));
	await expect(total).toHaveText(eur(annual + 10 + 2.5));
	await page.getByRole('button', { name: 'Sem doação' }).click();
	await expect(donation).toHaveValue('0');
	await expect(total).toHaveText(eur(annual + 10));
	// Out-of-range donations show a hint instead of a misleading total.
	for (const value of ['-1', '1000']) {
		await donation.fill(value);
		await expect(summary).toContainText('Indica uma doação entre 0 € e 999 € para veres');
	}
	await donation.fill('999');
	await expect(page.getByRole('button', { name: 'Aumentar doação' })).toBeDisabled();
	await expect(total).toHaveText(eur(annual + 10 + 999));
	for (const width of [320, 390, 943]) {
		await page.setViewportSize({ width, height: 887 });
		expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
			true
		);
	}
	await donation.fill('');
	await expect(total).toHaveText(eur(annual + 10));
	// Applications are made in QuotaGest; the page only links there.
	await expect(page.getByRole('link', { name: /Inscrever-me na associação/ })).toHaveAttribute(
		'href',
		association.membershipUrl
	);
	await expect(page.getByRole('button', { name: 'Continuar', exact: true })).toHaveCount(0);
	await expect(page.getByRole('list').filter({ hasText: 'Sobre ti' })).toHaveCount(0);
});
test('accountless application, admin approval, private proof and admission', async ({
	page,
	browser
}) => {
	// The public form moved to QuotaGest; existing applications are still handled in the panel.
	await db.insert(applications).values({
		id: crypto.randomUUID(),
		email: candidate,
		details: {
			...application,
			name: 'Candidato Teste',
			citizenCard: 'TEST',
			birthDate: '1990-01-01',
			monthly: 350,
			periodicity: 'anual',
			email: candidate
		}
	});
	expect(await db.select().from(user).where(eq(user.email, candidate))).toHaveLength(0);
	const [a] = await db.select().from(applications).where(eq(applications.email, candidate));
	expect(a.details.monthly).toBe(350);
	const adminContext = await browser.newContext();
	const adminPage = await adminContext.newPage();
	await login(adminPage);
	await adminPage.getByRole('button', { name: 'Candidaturas', exact: true }).click();
	await adminPage.getByLabel('Pesquisar candidaturas').fill(applicationRef(a.id).toLowerCase());
	const card = adminPage
		.locator('details')
		.filter({ has: adminPage.locator('summary').filter({ hasText: candidate }) })
		.first();
	await card.locator('summary').first().click();
	const suggested = firstPeriod(lisbonMonth(new Date()), a.details.periodicity);
	await expect(card.getByLabel('Primeiro dia do período')).toHaveValue(suggested.start);
	await expect(card.getByLabel('Último dia do período')).toHaveValue(suggested.end);
	await expect(card.getByLabel('Número de meses de quota')).toHaveValue(String(suggested.months));
	await expect(card).toContainText('O primeiro período vai até ' + calendarDate(suggested.end));
	await expect(card).toContainText('Nascimento: 1 de janeiro de 1990');
	await expect(card.getByRole('button', { name: 'Pedir correções' })).toHaveAttribute(
		'aria-describedby',
		'note-hint-' + a.id
	);
	await expect(card.locator('#note-hint-' + a.id)).toContainText('Escreve uma mensagem');
	await card.getByLabel('Primeiro dia do período').fill('2026-11-01');
	await card.getByLabel('Último dia do período').fill('2026-12-31');
	const errors: string[] = [];
	adminPage.on('pageerror', (e) => errors.push(e.message));
	for (const value of ['', '1.5', '0', '13']) {
		await card.getByLabel('Número de meses de quota').fill(value);
		await expect(card.getByRole('alert')).toContainText('número inteiro de meses');
		await expect(card.getByRole('button', { name: 'Aprovar e enviar instruções' })).toBeDisabled();
	}
	expect(errors).toEqual([]);
	await card.getByLabel('Número de meses de quota').fill('2');
	await expect(card.getByRole('alert')).toHaveCount(0);
	await card.getByRole('checkbox').check();
	await card.getByRole('button', { name: 'Aprovar e enviar instruções' }).click();
	await expect(card.getByText('Montante esperado:', { exact: false })).toBeVisible();
	const headers = { origin: 'http://localhost:5174' };
	const proof = await adminPage.request.post('/api/upload', {
		headers,
		multipart: {
			kind: 'proof',
			applicationId: a.id,
			file: {
				name: 'proof.pdf',
				mimeType: 'application/pdf',
				buffer: Buffer.from('%PDF-1.4\n% synthetic proof\n%%EOF')
			}
		}
	});
	expect(proof.status()).toBe(200);
	const proofId = (await proof.json()).id;
	expect((await page.request.get('/media/' + proofId)).status()).toBe(404);
	await expect(card.getByRole('checkbox')).not.toBeChecked();
	await card.getByLabel('Montante recebido no banco (€)').fill('17');
	await card.getByLabel('Número oficial do QuotaGest').fill('Q-' + run);
	await card.getByRole('checkbox').check();
	await card.getByRole('button', { name: 'Concluir admissão' }).click();
	await expect(card.locator('summary').first()).toContainText('Admissão concluída');
	await expect(card.locator('a[href="/media/' + proofId + '"]')).toBeVisible();
	await adminContext.close();
});
test('admin drafts, direct publishing, activity tag, document privacy and offers', async ({
	page,
	browser
}) => {
	await login(page);
	await page.goto('/admin/editor?kind=news');
	await page.getByLabel('Título / nome comercial').fill('Rascunho ' + run);
	await page.getByRole('button', { name: 'Guardar rascunho' }).click();
	await expect(page).toHaveURL(/\/admin$/);
	const [draft] = await db
		.select()
		.from(contents)
		.where(eq(contents.ownerId, id))
		.orderBy(desc(contents.updatedAt));
	await page.goto('/admin/editor?id=' + draft.id);
	await expect(page.getByLabel('Resumo')).toHaveValue('');
	await page.getByRole('combobox', { name: /^Tipo/ }).first().selectOption('activity');
	await page.getByLabel('Resumo').fill('Atividade de teste para reunir os vizinhos.');
	await page.getByLabel('Local / zona ou morada').fill('Bairro Exemplo');
	await page.getByLabel('Data de início').fill('2026-12-01');
	await page.getByLabel('Texto do bloco 1').fill('<script>window.unsafe=true</script> Encontro.');
	await page.getByRole('button', { name: 'Pré-visualizar', exact: true }).click();
	await expect(page.getByLabel('Pré-visualização privada')).toContainText('Atividade');
	await page.getByRole('button', { name: 'Publicar', exact: true }).click();
	await expect(page).toHaveURL(/\/admin$/);
	const anonymous = await browser.newContext();
	const visitor = await anonymous.newPage();
	await visitor.goto('/publicacoes/' + draft.slug);
	await expect(visitor.getByText('Atividade', { exact: true })).toBeVisible();
	await expect(
		visitor.getByText('<script>window.unsafe=true</script> Encontro.', { exact: true })
	).toBeVisible();
	await expect(visitor.getByRole('button', { name: /Apoiar/ })).toHaveCount(0);
	await visitor.getByRole('button', { name: 'Partilhar' }).click();
	await expect(visitor.getByRole('link', { name: 'Enviar por WhatsApp' })).toBeVisible();
	const headers = { origin: 'http://localhost:5174' };
	const p = await page.request.post('/api/content-save', {
		headers,
		data: {
			kind: 'provider',
			publish: true,
			content: { ...article, title: 'Oficina ' + run, businessEmail: 'public@example.test' },
			representative: { name: 'Nome privado', number: 'Número privado', confirmed: true }
		}
	});
	expect(p.status()).toBe(200);
	const provider = (await p.json()).id;
	const o = await page.request.post('/api/content-save', {
		headers,
		data: { kind: 'offer', providerId: provider, publish: true, content: article }
	});
	expect(o.status()).toBe(200);
	const offer = (await o.json()).id;
	const response = await visitor.goto('/vantagens/' + offer);
	expect(await response?.text()).not.toContain('Nome privado');
	await expect(visitor.getByRole('link', { name: 'public@example.test' })).toBeVisible();
	await page.request.post('/api/content-withdraw', { headers, data: { id: provider, version: 1 } });
	await visitor.reload();
	await expect(
		visitor.getByRole('heading', { name: 'Esta vantagem já não está ativa.' })
	).toBeVisible();
	await anonymous.close();
});

test('non-payment application decisions ignore invalid payment months', async ({ page }) => {
	await login(page);
	for (const action of ['changes', 'rejected', 'correct'] as const) {
		const applicationId = crypto.randomUUID();
		const recipient = `${action}-${run}@example.test`;
		await db.insert(applications).values({
			id: applicationId,
			email: recipient,
			details: { ...application, email: recipient }
		});
		try {
			await page.goto('/admin?section=Candidaturas');
			const card = page
				.locator('details')
				.filter({ has: page.locator('summary').filter({ hasText: recipient }) })
				.first();
			await card.locator('summary').first().click();
			await card.getByLabel('Número de meses de quota').fill('1.5');
			await expect(card.getByRole('alert')).toContainText('número inteiro de meses');
			await expect(
				card.getByRole('button', { name: 'Aprovar e enviar instruções' })
			).toBeDisabled();
			await card.getByLabel('Mensagem privada ao candidato').fill('Confirmado em teste sintético.');
			if (action === 'correct') {
				await card.getByText('Registar correções recebidas por e-mail', { exact: true }).click();
				await card.getByLabel('Morada', { exact: true }).fill('Morada corrigida em teste');
			}
			const response = page.waitForResponse(
				(r) => r.url().endsWith('/api/application-review') && r.request().method() === 'POST'
			);
			const button = {
				changes: 'Pedir correções',
				rejected: 'Não aprovar candidatura',
				correct: 'Guardar correções'
			}[action];
			await card.getByRole('button', { name: button, exact: true }).click();
			const result = await response;
			expect(result.status()).toBe(200);
			expect(result.request().postDataJSON()).not.toHaveProperty('months');
			const [saved] = await db
				.select()
				.from(applications)
				.where(eq(applications.id, applicationId));
			expect(saved.state).toBe(action === 'correct' ? 'review' : action);
			expect(saved.history).toHaveLength(1);
			if (action === 'correct') expect(saved.details.address).toBe('Morada corrigida em teste');
		} finally {
			await db.delete(applications).where(eq(applications.id, applicationId));
			await db.delete(outbox).where(eq(outbox.recipient, recipient));
		}
	}
});
test('server blocks removed operations, cross-origin mutations and unknown login', async ({
	request
}) => {
	for (const op of [
		'apply',
		'application-code',
		'application-verify',
		'start',
		'support',
		'import',
		'import-preview',
		'member-status',
		'content-review',
		'content-suspend'
	]) {
		const removed = await request.post('/api/' + op, {
			headers: { origin: 'http://localhost:5174' },
			data: {}
		});
		expect(removed.status()).toBe(404);
		// error(...) messages reach the client unchanged; handleError only masks unexpected errors.
		expect((await removed.json()).message).toBe('Operação inexistente.');
	}
	const crossOrigin = await request.post('/api/content-save', {
		headers: { origin: 'https://evil.test' },
		data: {}
	});
	expect(crossOrigin.status()).toBe(403);
	expect((await crossOrigin.json()).message).toBe('Origem inválida.');
	// Anonymous calls are refused before validation, so no field names or rules leak.
	for (const op of ['application-review', 'content-save', 'content-withdraw']) {
		const anonymous = await request.post('/api/' + op, {
			headers: { origin: 'http://localhost:5174' },
			data: {}
		});
		expect(anonymous.status()).toBe(401);
		expect(await anonymous.json()).not.toHaveProperty('fieldErrors');
	}
	const unknown = 'unknown-' + run + '@example.test';
	await request.post('/api/auth/email-otp/send-verification-otp', {
		headers: { origin: 'http://localhost:5174' },
		data: { email: unknown, type: 'sign-in' }
	});
	expect(await db.select().from(user).where(eq(user.email, unknown))).toHaveLength(0);
});

test('document draft files stay private until publication; institutional changes preserve public text', async ({
	page,
	browser
}) => {
	await login(page);
	await page.goto('/admin/editor?kind=document');
	await page.getByLabel('Título / nome comercial').fill('Plano de teste ' + run);
	await page.getByLabel('Resumo').fill('Documento fictício para verificação de publicação.');
	await page.getByLabel('Texto do bloco 1').fill('Texto de apresentação do documento.');
	await page.getByLabel('Categoria documental').selectOption('Plano de Atividades');
	await page.getByLabel('Ano', { exact: true }).fill('2027');
	await page.getByLabel('Adicionar PDF').setInputFiles({
		name: 'plan.pdf',
		mimeType: 'application/pdf',
		buffer: Buffer.from('%PDF-1.4\n% synthetic plan\n%%EOF')
	});
	await expect(page.getByRole('link', { name: 'PDF 1', exact: true })).toBeVisible();
	const media = await page.getByRole('link', { name: 'PDF 1', exact: true }).getAttribute('href');
	const anonymous = await browser.newContext();
	const visitor = await anonymous.newPage();
	expect((await visitor.request.get(media!)).status()).toBe(404);
	await page.getByRole('button', { name: 'Guardar rascunho' }).click();
	await expect(page).toHaveURL(/\/admin$/);
	const [doc] = await db
		.select()
		.from(contents)
		.where(eq(contents.ownerId, id))
		.orderBy(desc(contents.updatedAt));
	await page.goto('/admin/editor?id=' + doc.id);
	await page.getByRole('button', { name: 'Publicar', exact: true }).click();
	await expect(page).toHaveURL(/\/admin$/);
	expect((await visitor.request.get(media!)).status()).toBe(200);
	await visitor.goto('/plano-de-atividades');
	await expect(visitor.getByText('Plano de teste ' + run, { exact: true })).toBeVisible();
	const [institution] = await db.select().from(contents).where(eq(contents.slug, 'associacao'));
	await page.goto('/admin/editor?id=' + institution.id);
	await page.getByLabel('Resumo').fill('Alteração institucional privada ' + run);
	await page.getByRole('button', { name: 'Guardar rascunho' }).click();
	await expect(page).toHaveURL(/\/admin$/);
	await visitor.goto('/associacao');
	await expect(
		visitor.getByText('Alteração institucional privada ' + run, { exact: true })
	).toHaveCount(0);
	await anonymous.close();
});

test('published contact actions require a public email or phone', async ({ page, browser }) => {
	await login(page);
	const [institution] = await db.select().from(contents).where(eq(contents.slug, 'contactos'));
	expect(institution.published).not.toBeNull();
	const anonymous = await browser.newContext();
	const visitor = await anonymous.newPage();
	try {
		for (const [publicEmail, publicPhone] of [
			['', ''],
			['   ', '   '],
			['contact@example.test', ''],
			['', '912 345 678'],
			['contact@example.test', '912 345 678']
		]) {
			await page.goto('/admin/editor?id=' + institution.id);
			await page.getByLabel('E-mail público').fill(publicEmail);
			await page.getByLabel('Telefone público').fill(publicPhone);
			await page.getByRole('button', { name: 'Publicar', exact: true }).click();
			await expect(page).toHaveURL(/\/admin$/);
			expect((await visitor.goto('/contactos'))?.status()).toBe(200);
			for (const region of [visitor.locator('.contact-details'), visitor.locator('footer')]) {
				const emailLink = region.locator('a[href^="mailto:"]');
				const phoneLink = region.locator('a[href^="tel:"]');
				await expect(emailLink).toHaveCount(publicEmail.trim() ? 1 : 0);
				await expect(phoneLink).toHaveCount(publicPhone.trim() ? 1 : 0);
				if (publicEmail.trim())
					await expect(emailLink).toHaveAttribute('href', 'mailto:' + publicEmail);
				if (publicPhone.trim())
					await expect(phoneLink).toHaveAttribute('href', 'tel:' + publicPhone.replace(/\s/g, ''));
			}
			await expect(visitor.locator('footer small')).toHaveCount(publicPhone.trim() ? 1 : 0);
			await expect(visitor.locator('.contact-details address')).toHaveCount(
				institution.published!.location?.trim() ? 1 : 0
			);
		}
		await db.execute(sql`update contents
			set published = json_remove(published, '$.businessEmail', '$.businessPhone', '$.location')
			where id = ${institution.id}`);
		expect((await visitor.goto('/contactos'))?.status()).toBe(200);
		await expect(visitor.locator('.contact-details a')).toHaveCount(0);
		await expect(visitor.locator('footer a[href^="mailto:"], footer a[href^="tel:"]')).toHaveCount(
			0
		);
		// Without a published address the card is not shown at all.
		await expect(visitor.locator('.contact-details address')).toHaveCount(0);
	} finally {
		await db.update(contents).set(institution).where(eq(contents.id, institution.id));
		await anonymous.close();
	}
});
