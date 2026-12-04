import { error } from '@sveltejs/kit';
import { db } from './db';
import { rateLimits } from './schema';
import { eq, sql } from 'drizzle-orm';
const utcDatetime = (date: Date) => date.toISOString().replace('T', ' ').replace('Z', '');
export function signedIn(locals: App.Locals) {
	if (!locals.user || !locals.user.emailVerified)
		error(401, 'Inicia sessão com o teu e-mail confirmado.');
	return locals.user;
}
export function administrator(locals: App.Locals) {
	const u = signedIn(locals);
	if (!locals.administrator?.enabled) error(403, 'Acesso reservado à administração.');
	return u;
}
export function admin(locals: App.Locals) {
	const u = administrator(locals);
	if (!locals.adminVerified) error(403, 'É necessário o segundo fator de administrador.');
	return u;
}
/** Behind a proxy without a trusted client IP header every visitor shares one address,
 * so signed-in users get their own bucket and anonymous traffic cannot lock them out. */
export const requestBucket = (locals: App.Locals, address: string | undefined) =>
	'request:' + (locals.user ? 'user:' + locals.user.id : (address ?? 'unknown'));
export async function rateLimit(key: string, max = 10, seconds = 600) {
	const now = new Date(),
		expires = new Date(now.getTime() + seconds * 1000);
	// Raw SQL parameters must use the same UTC datetime text as Drizzle's datetime columns.
	const nowUtc = utcDatetime(now),
		expiresUtc = utcDatetime(expires);
	// The upsert locks the row until commit, so each request reads back its own count.
	// MariaDB applies the assignments in order: expires_at must be compared before it changes.
	const r = await db.transaction(async (tx) => {
		await tx
			.insert(rateLimits)
			.values({ key, count: 1, expiresAt: expires })
			.onDuplicateKeyUpdate({
				set: {
					count: sql`CASE WHEN ${rateLimits.expiresAt}<${nowUtc} THEN 1 ELSE ${rateLimits.count}+1 END`,
					expiresAt: sql`CASE WHEN ${rateLimits.expiresAt}<${nowUtc} THEN ${expiresUtc} ELSE ${rateLimits.expiresAt} END`
				}
			});
		const [row] = await tx.select().from(rateLimits).where(eq(rateLimits.key, key));
		return row;
	});
	if (r.count > max) error(429, 'Demasiadas tentativas. Aguarda alguns minutos.');
}
