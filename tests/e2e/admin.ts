import { test, expect, type Page } from '@playwright/test';
import 'dotenv/config';
import { eq, desc } from 'drizzle-orm';
import { TOTP } from 'otpauth';
import { connect } from '../../src/lib/server/db';
import { user, administrators, outbox, rateLimit, rateLimits } from '../../src/lib/server/schema';
import { seal } from '../../src/lib/server/crypto';

/**
 * Registers one administrator for the calling spec file and returns its database pool and login.
 * Each file gets a pool of its own because it closes the pool when its tests finish.
 */
export function adminFixture(prefix: string, name: string) {
	const { db, pool } = connect();
	const run = Date.now(),
		email = `${prefix}-${run}@example.test`,
		id = crypto.randomUUID(),
		totp = new TOTP({ issuer: 'Teste', label: email });
	test.beforeAll(async () => {
		if (!process.env.DATABASE_URL?.endsWith('/associacao_e2e')) throw Error('Isolated DB required');
		await db.insert(user).values({ id, name, email, emailVerified: false });
		await db.insert(administrators).values({ userId: id, totpSecret: seal(totp.secret.base32) });
	});
	test.beforeEach(async () => {
		await db.delete(rateLimit);
		await db.delete(rateLimits);
		await db
			.update(administrators)
			.set({ lastTotpStep: null })
			.where(eq(administrators.userId, id));
	});
	test.afterAll(async () => {
		await pool.end();
	});
	async function login(page: Page) {
		await page.goto('/admin/login');
		await page.getByLabel('E-mail', { exact: true }).fill(email);
		await page.getByRole('button', { name: 'Receber código' }).click();
		await expect(page.getByLabel('Código de 6 algarismos')).toBeVisible();
		const [mail] = await db
			.select()
			.from(outbox)
			.where(eq(outbox.recipient, email))
			.orderBy(desc(outbox.createdAt));
		await page.getByLabel('Código de 6 algarismos').fill(mail.body.match(/\b\d{6}\b/)![0]);
		await page.getByRole('button', { name: 'Entrar', exact: true }).click();
		await expect(page).toHaveURL(/\/admin$/);
		await expect(page.getByLabel('Código', { exact: true })).toHaveAttribute(
			'autocomplete',
			'one-time-code'
		);
		await page.getByLabel('Código', { exact: true }).fill(totp.generate());
		await page.getByRole('button', { name: 'Verificar acesso' }).click();
		await expect(page.getByRole('button', { name: 'Candidaturas', exact: true })).toBeVisible();
	}
	return { db, run, id, login };
}
