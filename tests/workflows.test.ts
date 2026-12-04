import { beforeAll, afterAll, describe, it, expect, vi } from 'vitest';
import { applicationRef } from '../src/lib/presentation';
import { and, eq, inArray, isNotNull, desc } from 'drizzle-orm';
import { db, pool } from '../src/lib/server/db';
import {
	user,
	administrators,
	applications,
	contents,
	uploads,
	outbox,
	audit,
	rateLimits
} from '../src/lib/server/schema';
import { rateLimit, requestBucket } from '../src/lib/server/access';
import { reviewApplication } from '../src/lib/server/applications';
import { saveContent, withdrawContent } from '../src/lib/server/workflows';
import { sendMail, privateSubjects } from '../src/lib/server/mail';
import { publicContents } from '../src/lib/server/content';
import { GET as file } from '../src/routes/media/[id]/+server';
import { application, article } from './fixtures';
const prefix = 'refinement-' + crypto.randomUUID(),
	email = prefix + '@example.test';
let admin: App.Locals,
	reference = '',
	news = '',
	provider = '',
	offer = '';
beforeAll(async () => {
	if (!process.env.DATABASE_URL?.endsWith('/associacao_e2e')) throw Error('Use isolated associacao_e2e');
	await db.insert(user).values({
		id: prefix,
		name: 'Private administrator',
		email: 'admin-' + email,
		emailVerified: true
	});
	const [u] = await db.select().from(user).where(eq(user.id, prefix));
	await db.insert(administrators).values({ userId: u.id, enabled: true });
	const [a] = await db.select().from(administrators).where(eq(administrators.userId, u.id));
	admin = { user: u, administrator: a, adminVerified: true, session: null };
});
afterAll(async () => {
	await db.delete(uploads).where(eq(uploads.ownerId, prefix));
	// MariaDB checks the provider reference row by row: offers go before their providers.
	await db
		.delete(contents)
		.where(and(eq(contents.ownerId, prefix), isNotNull(contents.providerId)));
	await db.delete(contents).where(eq(contents.ownerId, prefix));
	await db.delete(applications).where(eq(applications.email, email));
	await db.delete(outbox).where(inArray(outbox.recipient, [email, 'admin-' + email]));
	await db.delete(audit).where(eq(audit.actor, prefix));
	await db.delete(user).where(eq(user.id, prefix));
	await pool.end();
});
describe('application submission limits', () => {
	it('counts the first attempt in Lisbon time and resets only after expiry', async () => {
		const key = prefix + '-limit';
		vi.stubEnv('TZ', 'Europe/Lisbon');
		vi.useFakeTimers({ toFake: ['Date'] });
		vi.setSystemTime(new Date('2026-10-06T12:00:00Z'));
		try {
			for (let i = 0; i < 3; i++) await rateLimit(key, 3, 600);
			await expect(rateLimit(key, 3, 600)).rejects.toMatchObject({ status: 429 });
			const [blocked] = await db.select().from(rateLimits).where(eq(rateLimits.key, key));
			expect(blocked.count).toBe(4);
			expect(blocked.expiresAt.toISOString()).toBe('2026-10-06T12:10:00.000Z');
			vi.advanceTimersByTime(601000);
			await rateLimit(key, 3, 600);
			const [reset] = await db.select().from(rateLimits).where(eq(rateLimits.key, key));
			expect(reset.count).toBe(1);
			expect(reset.expiresAt.toISOString()).toBe('2026-10-06T12:20:01.000Z');
		} finally {
			vi.useRealTimers();
			vi.unstubAllEnvs();
			await db.delete(rateLimits).where(eq(rateLimits.key, key));
		}
	});
	it('enforces the same maximum under simultaneous requests', async () => {
		const key = prefix + '-concurrent-limit';
		try {
			const results = await Promise.allSettled(
				Array.from({ length: 10 }, () => rateLimit(key, 3, 600))
			);
			expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(3);
			for (const result of results.filter((result) => result.status === 'rejected'))
				expect(result.reason).toMatchObject({ status: 429 });
		} finally {
			await db.delete(rateLimits).where(eq(rateLimits.key, key));
		}
	});
	it('keeps signed-in users out of the shared anonymous bucket behind a proxy', async () => {
		const anonymous: App.Locals = {
			user: null,
			session: null,
			administrator: null,
			adminVerified: false
		};
		// Behind Passenger every visitor reaches the app without a socket address.
		const shared = requestBucket(anonymous, undefined),
			own = requestBucket(admin, undefined);
		expect(own).not.toBe(shared);
		try {
			for (let i = 0; i < 3; i++) await rateLimit(shared, 3, 600);
			await expect(rateLimit(shared, 3, 600)).rejects.toMatchObject({ status: 429 });
			await expect(rateLimit(own, 3, 600)).resolves.toBeUndefined();
		} finally {
			await db.delete(rateLimits).where(inArray(rateLimits.key, [shared, own]));
		}
	});
});
describe('accountless candidature and admin payment', () => {
	// New applications are made in QuotaGest; the panel still handles the ones already stored.
	beforeAll(async () => {
		reference = crypto.randomUUID();
		await db.insert(applications).values({
			id: reference,
			email,
			details: { ...application, email }
		});
	});
	it('cannot modify original consent during administrative correction', async () => {
		await expect(
			reviewApplication(admin, {
				id: reference,
				action: 'correct',
				revision: 0,
				note: 'Correção por e-mail',
				details: { ...application, email, emailNews: true }
			})
		).rejects.toMatchObject({ status: 400 });
	});
	it('repeated correction decisions do not duplicate notifications or history', async () => {
		const decision = { id: reference, action: 'changes' as const, note: 'Confirma a morada.' };
		await Promise.all([reviewApplication(admin, decision), reviewApplication(admin, decision)]);
		const [a] = await db.select().from(applications).where(eq(applications.id, reference));
		expect(a.history.filter((h) => h.note === 'changes: Confirma a morada.')).toHaveLength(1);
		const messages = await db.select().from(outbox).where(eq(outbox.recipient, email));
		const changes = messages.filter((m) => m.body.includes('Confirma a morada.'));
		expect(changes).toHaveLength(1);
		expect(changes[0].body).toContain('Candidatura ' + applicationRef(reference));
		expect(changes[0].body).not.toContain(reference);
	});
	it('stores corrections and historical data', async () => {
		await reviewApplication(admin, {
			id: reference,
			action: 'changes',
			note: 'Confirma a morada.'
		});
		await reviewApplication(admin, {
			id: reference,
			action: 'correct',
			revision: 1,
			note: 'Morada confirmada por e-mail',
			details: { ...application, email, address: 'Morada corrigida' }
		});
		const [a] = await db.select().from(applications).where(eq(applications.id, reference));
		expect(a.state).toBe('review');
		expect(a.history.at(-1)?.details?.address).toBe(application.address);
	});
	it('rejects simultaneous and missing-revision corrections without losing the first edit', async () => {
		const [initial] = await db.select().from(applications).where(eq(applications.id, reference));
		const changes = ['Primeira morada', 'Segunda morada'].map((address) => ({
			id: reference,
			action: 'correct' as const,
			revision: initial.history.length,
			note: 'Correção concorrente',
			details: { ...initial.details, address }
		}));
		const results = await Promise.allSettled(
			changes.map((input) => reviewApplication(admin, input))
		);
		expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
		expect(results.find((r) => r.status === 'rejected')).toMatchObject({ reason: { status: 409 } });
		const [saved] = await db.select().from(applications).where(eq(applications.id, reference));
		expect(saved.history).toHaveLength(initial.history.length + 1);
		expect(saved.details.address).toBe(
			changes[results.findIndex((r) => r.status === 'fulfilled')].details.address
		);
		await expect(
			reviewApplication(admin, { ...changes[0], revision: undefined })
		).rejects.toMatchObject({ status: 409 });
		const beforeAudit = await db.select().from(audit).where(eq(audit.actor, prefix));
		await expect(reviewApplication(admin, changes[1])).rejects.toMatchObject({ status: 409 });
		expect(await db.select().from(audit).where(eq(audit.actor, prefix))).toEqual(beforeAudit);
		const [unchanged] = await db.select().from(applications).where(eq(applications.id, reference));
		expect(unchanged).toEqual(saved);
		await reviewApplication(admin, {
			...changes[0],
			revision: saved.history.length,
			details: { ...saved.details, phone: '+351910111222' }
		});
		const [fresh] = await db.select().from(applications).where(eq(applications.id, reference));
		expect(fresh.details.address).toBe(saved.details.address);
		expect(fresh.details.phone).toBe('+351910111222');
	});
	it('requires second factor and explicit correct payment totals', async () => {
		await expect(
			reviewApplication({ ...admin, adminVerified: false }, { id: reference, action: 'approve' })
		).rejects.toMatchObject({ status: 403 });
		await expect(
			reviewApplication(admin, {
				id: reference,
				action: 'approve',
				start: '2026-11-01',
				end: '2026-12-31',
				months: 2,
				amount: 1,
				confirmed: true
			})
		).rejects.toThrow();
	});
	it('approval persists when email fails and keeps payment details private', async () => {
		const old = process.env.MAIL_TRANSPORT;
		process.env.MAIL_TRANSPORT = 'brevo';
		vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
		try {
			const result = await reviewApplication(admin, {
				id: reference,
				action: 'approve',
				start: '2026-11-01',
				end: '2026-12-31',
				months: 2,
				amount: application.monthly * 2 + 1000,
				confirmed: true
			});
			expect(result.warning).toContain('Decisão guardada');
		} finally {
			process.env.MAIL_TRANSPORT = old;
			vi.unstubAllGlobals();
		}
		const [mail] = await db
			.select()
			.from(outbox)
			.where(eq(outbox.recipient, email))
			.orderBy(desc(outbox.createdAt));
		expect(mail.body).toContain('IBAN:');
		expect(mail.body).toContain('Quota:');
		expect(mail.body).toContain('Referência: ' + applicationRef(reference));
		expect(mail.body).not.toContain(reference);
		expect(mail.body).not.toContain('/area');
		expect(JSON.stringify(await publicContents())).not.toContain(reference);
	});
	it('official numbers remain unique under concurrent admissions', async () => {
		const ids = [crypto.randomUUID(), crypto.randomUUID()];
		try {
			await db.insert(applications).values(
				ids.map((id, i) => ({
					id,
					email: `${i}-${email}`,
					details: { ...application, email: `${i}-${email}` },
					state: 'payment',
					amount: 1200
				}))
			);
			const results = await Promise.allSettled(
				ids.map((id) =>
					reviewApplication(admin, {
						id,
						action: 'activate',
						amount: 1200,
						number: 'UNIQUE-' + prefix,
						confirmed: true
					})
				)
			);
			expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
		} finally {
			await db.delete(applications).where(inArray(applications.id, ids));
			await db.delete(outbox).where(
				inArray(
					outbox.recipient,
					ids.map((_, i) => `${i}-${email}`)
				)
			);
		}
	});
	it('payment confirmation is idempotent and requires official number', async () => {
		await expect(
			reviewApplication(admin, {
				id: reference,
				action: 'activate',
				amount: application.monthly * 2 + 1000,
				confirmed: true
			})
		).rejects.toThrow();
		const action = {
			id: reference,
			action: 'activate' as const,
			amount: application.monthly * 2 + 1000,
			confirmed: true,
			number: 'Q-' + prefix
		};
		await Promise.all([reviewApplication(admin, action), reviewApplication(admin, action)]);
		const rows = await db.select().from(audit).where(eq(audit.actor, prefix));
		expect(
			rows.filter((x) => x.action === 'application:activate' && x.target === reference)
		).toHaveLength(1);
	});
});
describe('direct editorial publication', () => {
	it('saves incomplete board members while publication enforces completeness', async () => {
		const content = { ...article, people: [{ name: 'Pessoa', role: '', group: '', image: '' }] };
		const saved = await saveContent(admin, { kind: 'page', publish: false, content });
		expect((await publicContents()).some((c) => c.id === saved.id)).toBe(false);
		await expect(
			saveContent(admin, { id: saved.id, version: 1, kind: 'page', publish: true, content })
		).rejects.toThrow();
	});
	it('rejects anonymous and non-admin writers', async () => {
		await expect(
			saveContent(
				{ ...admin, user: null },
				{ kind: 'news', publish: false, content: { title: 'Unauthorized' } }
			)
		).rejects.toMatchObject({ status: 401 });
		await expect(
			saveContent(
				{ ...admin, administrator: null },
				{ kind: 'news', publish: false, content: { title: 'Unauthorized' } }
			)
		).rejects.toMatchObject({ status: 403 });
	});
	it('saves partial drafts privately and enforces completeness to publish', async () => {
		news = (
			await saveContent(admin, {
				kind: 'news',
				publish: false,
				content: { title: 'Draft ' + prefix }
			})
		).id;
		expect((await publicContents()).some((c) => c.id === news)).toBe(false);
		await expect(
			saveContent(admin, {
				id: news,
				version: 1,
				kind: 'news',
				publish: true,
				content: { title: 'Draft' }
			})
		).rejects.toThrow();
	});
	it('publishes directly with explicit author', async () => {
		await saveContent(admin, {
			id: news,
			version: 1,
			kind: 'news',
			publish: true,
			content: { ...article, title: 'Public ' + prefix, author: 'Public author' }
		});
		expect((await publicContents()).find((c) => c.id === news)?.author).toBe('Public author');
	});
	it('retains approved version and kind while editing', async () => {
		await saveContent(admin, {
			id: news,
			version: 2,
			kind: 'activity',
			publish: false,
			content: { title: 'Activity draft' }
		});
		const p = (await publicContents()).find((c) => c.id === news);
		expect(p?.kind).toBe('news');
		expect(p?.content.title).toBe('Public ' + prefix);
	});
	it('detects simultaneous edits', async () => {
		const results = await Promise.allSettled([
			saveContent(admin, {
				id: news,
				version: 3,
				kind: 'activity',
				publish: false,
				content: { title: 'A' }
			}),
			saveContent(admin, {
				id: news,
				version: 3,
				kind: 'activity',
				publish: false,
				content: { title: 'B' }
			})
		]);
		expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
	});
	it('requires activity date/location, rejects end before start', async () => {
		await expect(
			saveContent(admin, {
				kind: 'activity',
				publish: true,
				content: { ...article, starts: '', location: '' }
			})
		).rejects.toThrow();
		await expect(
			saveContent(admin, {
				kind: 'activity',
				publish: true,
				content: { ...article, starts: '2026-10-02', ends: '2026-10-01' }
			})
		).rejects.toThrow();
	});
	it('rejects unknown attachments and proof masquerading as document', async () => {
		await expect(
			saveContent(admin, {
				kind: 'news',
				publish: true,
				content: { ...article, attachments: [crypto.randomUUID()] }
			})
		).rejects.toThrow();
		const id = crypto.randomUUID();
		await db.insert(uploads).values({
			id,
			ownerId: prefix,
			kind: 'proof',
			key: 'proof/' + id,
			mime: 'application/pdf',
			size: 1,
			applicationId: reference
		});
		await expect(
			saveContent(admin, {
				kind: 'news',
				publish: true,
				content: { ...article, attachments: [id] }
			})
		).rejects.toThrow();
		const event = {
			params: { id },
			locals: { ...admin, user: null, administrator: null, adminVerified: false }
		} as unknown as Parameters<typeof file>[0];
		await expect(file(event)).rejects.toMatchObject({ status: 404 });
	});
	it('requires manual representative confirmation and never exposes identity', async () => {
		await expect(
			saveContent(admin, { kind: 'provider', publish: true, content: article })
		).rejects.toThrow();
		provider = (
			await saveContent(admin, {
				kind: 'provider',
				publish: true,
				content: article,
				representative: {
					name: 'Private business owner',
					number: 'Private member number',
					confirmed: true
				}
			})
		).id;
		offer = (
			await saveContent(admin, {
				kind: 'offer',
				providerId: provider,
				publish: true,
				content: article
			})
		).id;
		const rows = await publicContents();
		expect(rows.some((c) => c.id === offer)).toBe(true);
		expect(JSON.stringify(rows)).not.toContain('Private business owner');
		expect(rows.find((c) => c.id === provider)?.author).toBe(null);
	});
	it('partial offer saves without provider; public relation survives draft edits', async () => {
		const partial = await saveContent(admin, {
			kind: 'offer',
			publish: false,
			content: { title: 'Partial offer' }
		});
		expect(partial.id).toBeTruthy();
		const other = (
			await saveContent(admin, {
				kind: 'provider',
				publish: false,
				content: { title: 'Other business' }
			})
		).id;
		await saveContent(admin, {
			id: offer,
			version: 1,
			kind: 'offer',
			providerId: other,
			publish: false,
			content: article
		});
		expect((await publicContents()).find((c) => c.id === offer)?.providerId).toBe(provider);
		await saveContent(admin, {
			id: provider,
			version: 1,
			kind: 'provider',
			publish: false,
			content: article,
			representative: { name: 'Private business owner', number: 'Q', confirmed: false }
		});
		expect((await publicContents()).some((c) => c.id === provider)).toBe(true);
		const another = await saveContent(admin, {
			kind: 'offer',
			providerId: provider,
			publish: true,
			content: article
		});
		expect((await publicContents()).some((c) => c.id === another.id)).toBe(true);
	});
	it('withdrawal hides provider and offers', async () => {
		await withdrawContent(admin, provider, 2);
		expect((await publicContents()).some((c) => [provider, offer].includes(c.id))).toBe(false);
	});
});

it.each(['rejection', 'timeout'])(
	'never persists an OTP in the managed mail outbox on %s',
	async (failure) => {
		const transport = process.env.MAIL_TRANSPORT;
		process.env.MAIL_TRANSPORT = 'brevo';
		vi.stubGlobal(
			'fetch',
			failure === 'timeout'
				? vi.fn().mockRejectedValue(new Error('timeout'))
				: vi.fn().mockResolvedValue({ ok: false })
		);
		try {
			await expect(sendMail(email, privateSubjects[1], 'Código: 987654', true)).rejects.toThrow();
			const [mail] = await db
				.select()
				.from(outbox)
				.where(eq(outbox.recipient, email))
				.orderBy(desc(outbox.createdAt));
			expect(mail.body).toBe('[código não guardado]');
		} finally {
			process.env.MAIL_TRANSPORT = transport;
			vi.unstubAllGlobals();
		}
	}
);
