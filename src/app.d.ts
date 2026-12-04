import type { auth } from './lib/server/auth';
import type { administrators } from './lib/server/schema';
declare global {
	namespace App {
		interface Locals {
			user: typeof auth.$Infer.Session.user | null;
			session: typeof auth.$Infer.Session.session | null;
			administrator: typeof administrators.$inferSelect | null;
			adminVerified: boolean;
		}
	}
}
export {};
