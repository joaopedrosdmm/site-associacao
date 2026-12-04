import 'dotenv/config';
import { db, pool } from '../src/lib/server/db';
import { user, administrators, session } from '../src/lib/server/schema';
import { eq } from 'drizzle-orm';
import { TOTP } from 'otpauth';
import { seal } from '../src/lib/server/crypto';
import { association } from '../src/lib/association';
const [email, name] = process.argv.slice(2);
if (!email || !name) throw new Error('Usage: npm run admin -- email name ');
const totp = new TOTP({ issuer: association.name, label: email });
await db.transaction(async (tx) => {
	let [u] = await tx.select().from(user).where(eq(user.email, email.toLowerCase()));
	if (!u) {
		const id = crypto.randomUUID();
		await tx.insert(user).values({ id, name, email: email.toLowerCase(), emailVerified: false });
		[u] = await tx.select().from(user).where(eq(user.id, id));
	}
	await tx
		.insert(administrators)
		.values({
			userId: u.id,
			enabled: true,
			totpSecret: seal(totp.secret.base32)
		})
		.onDuplicateKeyUpdate({
			set: {
				enabled: true,
				totpSecret: seal(totp.secret.base32),
				lastTotpStep: null
			}
		});
	await tx.delete(session).where(eq(session.userId, u.id));
});
console.log(
	'Import this secret into the administrator authenticator; do not put it in tickets or logs:'
);
console.log(totp.toString());
await pool.end();
