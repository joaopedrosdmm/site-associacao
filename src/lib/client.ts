import { createAuthClient } from 'better-auth/svelte';
import { emailOTPClient } from 'better-auth/client/plugins';
export const authClient = createAuthClient({ plugins: [emailOTPClient()] });
export class ApiError extends Error {
	constructor(
		message: string,
		public fieldErrors: Record<string, string> = {}
	) {
		super(message);
	}
}
export async function api(operation: string, body: unknown) {
	const r = await fetch('/api/' + operation, {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify(body)
	});
	const data = await r.json();
	if (!r.ok)
		throw new ApiError(data.message ?? 'Não foi possível concluir.', data.fieldErrors ?? {});
	return data;
}
