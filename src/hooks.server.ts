import { redirects } from '#lib/server/redirects.ts';
import type { Handle, HandleServerError } from '@sveltejs/kit/hooks';
import { auth } from '#lib/server/auth.ts';
import { db } from '#lib/server/db.ts';
import { administrators, stepups } from '#lib/server/schema.ts';
import { redirect, error } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { svelteKitHandler } from 'better-auth/svelte-kit';
import { building } from '$app/env';
export const handle: Handle = async ({ event, resolve }) => {
	if (event.url.pathname.startsWith('/api/auth/')) {
		const allowed = [
			'/api/auth/get-session',
			'/api/auth/sign-out',
			'/api/auth/email-otp/send-verification-otp',
			'/api/auth/sign-in/email-otp'
		];
		if (!allowed.includes(event.url.pathname)) error(404);
	}
	if (
		event.url.pathname === '/login' ||
		event.url.pathname === '/area' ||
		event.url.pathname.startsWith('/area/')
	)
		error(404);
	const destination = redirects[event.url.pathname.replace(/\/$/, '')];
	if (destination) redirect(301, destination);
	event.locals.user = null;
	event.locals.session = null;
	event.locals.administrator = null;
	event.locals.adminVerified = false;
	if (!building && event.request.headers.get('cookie')) {
		const s = await auth.api.getSession({ headers: event.request.headers });
		if (s) {
			event.locals.user = s.user;
			event.locals.session = s.session;
			event.locals.administrator =
				(await db.select().from(administrators).where(eq(administrators.userId, s.user.id)))[0] ??
				null;
			if (event.locals.administrator?.enabled) {
				const [step] = await db.select().from(stepups).where(eq(stepups.sessionId, s.session.id));
				event.locals.adminVerified = !!step && step.expiresAt > new Date();
			}
		}
	}
	const response = await svelteKitHandler({ event, resolve, auth, building });
	response.headers.set('X-Content-Type-Options', 'nosniff');
	response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
	response.headers.set('X-Frame-Options', 'DENY');
	response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
	if (event.url.protocol === 'https:')
		response.headers.set('Strict-Transport-Security', 'max-age=31536000');
	if (
		!!event.locals.user ||
		// The removed private area only; other public pages starting with /area stay indexable.
		event.url.pathname === '/area' ||
		event.url.pathname.startsWith('/area/') ||
		event.url.pathname.startsWith('/admin') ||
		event.url.pathname.startsWith('/api') ||
		event.url.pathname.startsWith('/login') ||
		event.url.pathname.startsWith('/aderir')
	) {
		response.headers.set('Cache-Control', 'private, no-store');
		response.headers.set('X-Robots-Tag', 'noindex, nofollow');
	}
	return response;
};
export const handleError: HandleServerError = ({ kind, error, event }) => {
	// Errors thrown with error(...) keep their own message and are not logged, as before SvelteKit 3.
	if (kind === 'app') return;
	const status = kind === 'unknown' ? 500 : error.status;
	console.error(
		JSON.stringify({
			event: 'request_failed',
			status,
			route: event.route.id,
			reference: crypto.randomUUID()
		})
	);
	return {
		message:
			status === 404
				? 'Página não encontrada.'
				: 'Não foi possível concluir o pedido. Tenta novamente.'
	};
};
