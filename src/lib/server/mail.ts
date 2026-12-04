import { db } from './db';
import { outbox } from './schema';
import { eq, sql } from 'drizzle-orm';
import nodemailer, { type Transporter } from 'nodemailer';
import { association } from '../association';
export const codeSubject = 'O teu código ' + association.name;
// Access codes expire quickly, so these are never listed or resent from the panel.
export const privateSubjects = [codeSubject, 'Confirma o teu e-mail — ' + association.name];
let smtp: Transporter | undefined;
// Port 465 uses implicit TLS; other ports upgrade with STARTTLS. Ten-second limits keep requests bounded.
const transport = () =>
	(smtp ??= nodemailer.createTransport({
		host: process.env.SMTP_HOST,
		port: Number(process.env.SMTP_PORT ?? 465),
		secure: Number(process.env.SMTP_PORT ?? 465) === 465,
		requireTLS: true,
		auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
		connectionTimeout: 10000,
		greetingTimeout: 10000,
		socketTimeout: 10000
	}));
export async function sendMail(
	recipient: string,
	subject: string,
	body: string,
	sensitive = false
) {
	const id = crypto.randomUUID();
	// Local mail is a development-only mailbox; production OTP bodies never enter the outbox.
	const local = process.env.MAIL_TRANSPORT === 'local' && process.env.NODE_ENV !== 'production';
	await db
		.insert(outbox)
		.values({ id, recipient, subject, body: sensitive && !local ? '[código não guardado]' : body });
	await deliver(id, recipient, subject, body);
	return id;
}
export async function deliver(id: string, recipient: string, subject: string, body: string) {
	if (process.env.MAIL_TRANSPORT === 'local' && process.env.NODE_ENV !== 'production') return;
	await db
		.update(outbox)
		.set({ attempts: sql`${outbox.attempts} + 1` })
		.where(eq(outbox.id, id));
	try {
		await transport().sendMail({
			from: { name: association.name, address: process.env.MAIL_FROM ?? association.email },
			to: recipient,
			subject,
			text: body
		});
	} catch {
		throw new Error('Não foi possível enviar o e-mail. A direção pode repetir o envio.');
	}
	await db.update(outbox).set({ sentAt: new Date(), body: '[entregue]' }).where(eq(outbox.id, id));
}
