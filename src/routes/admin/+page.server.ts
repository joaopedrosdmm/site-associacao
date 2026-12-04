import { redirect, error } from '@sveltejs/kit';
import { desc, eq, isNull, and, notInArray } from 'drizzle-orm';
import { db } from '#lib/server/db.ts';
import { privateSubjects } from '#lib/server/mail.ts';
import {
	applications,
	contents,
	uploads,
	outbox,
	audit,
	user,
	administrators
} from '#lib/server/schema.ts';
export async function load({ locals }) {
	if (!locals.user) redirect(303, '/admin/login');
	if (!locals.administrator?.enabled) error(403);
	if (!locals.adminVerified)
		return {
			verified: false,
			applications: [],
			content: [],
			proofs: [],
			mail: [],
			audit: [],
			actors: {} as Record<string, string>
		};
	return {
		verified: true,
		actors: Object.fromEntries(
			(
				await db
					.select({ id: user.id, name: user.name })
					.from(user)
					.innerJoin(administrators, eq(user.id, administrators.userId))
			).map((actor) => [actor.id, actor.name])
		) as Record<string, string>,
		applications: await db.select().from(applications).orderBy(desc(applications.createdAt)),
		content: await db.select().from(contents).orderBy(desc(contents.updatedAt)),
		proofs: await db.select().from(uploads).where(eq(uploads.kind, 'proof')),
		mail: await db
			.select({
				id: outbox.id,
				recipient: outbox.recipient,
				subject: outbox.subject,
				attempts: outbox.attempts
			})
			.from(outbox)
			.where(
				and(
					isNull(outbox.sentAt),
					notInArray(outbox.subject, privateSubjects)
				)
			),
		audit: await db.select().from(audit).orderBy(desc(audit.createdAt)).limit(100)
	};
}
