import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { emailOTP } from 'better-auth/plugins';
import { db } from './db';
import * as schema from './schema';
import { eq } from 'drizzle-orm';
import { APIError } from 'better-auth/api';
import { sendMail, codeSubject } from './mail';
export const auth = betterAuth({
	logger: { disabled: process.env.NODE_ENV === 'production' },
	database: drizzleAdapter(db, { provider: 'mysql', schema }),
	baseURL: process.env.BETTER_AUTH_URL,
	secret: process.env.BETTER_AUTH_SECRET,
	emailAndPassword: { enabled: false },
	session: { expiresIn: 60 * 60 * 24 * 7, updateAge: 60 * 60 * 24 },
	rateLimit: { enabled: true, storage: 'database' },
	databaseHooks: {
		session: {
			create: {
				before: async (session) => {
					const [a] = await db
						.select()
						.from(schema.administrators)
						.where(eq(schema.administrators.userId, session.userId));
					if (!a?.enabled) throw new APIError('FORBIDDEN', { message: 'Acesso indisponível.' });
					return { data: session };
				}
			}
		}
	},
	plugins: [
		emailOTP({
			disableSignUp: true,
			otpLength: 6,
			expiresIn: 600,
			allowedAttempts: 5,
			storeOTP: 'hashed',
			async sendVerificationOTP({ email, otp }) {
				const [a] = await db
					.select()
					.from(schema.user)
					.innerJoin(schema.administrators, eq(schema.user.id, schema.administrators.userId))
					.where(eq(schema.user.email, email.toLowerCase()));
				if (!a?.administrators.enabled) return;
				await sendMail(
					email,
					codeSubject,
					`O teu código de acesso é ${otp}. É válido durante 10 minutos. Não o partilhes.`,
					true
				);
			}
		})
	]
});
