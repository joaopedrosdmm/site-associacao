import { isAbsolute, resolve, sep } from 'node:path';
/** Fail closed before serving production traffic. Do not print secret values. */
/** @param {Record<string, string | undefined>} env */
export function validateProduction(env) {
	const required = [
		'DATABASE_URL',
		'BETTER_AUTH_URL',
		'BETTER_AUTH_SECRET',
		'DATA_ENCRYPTION_KEY',
		'MAIL_FROM',
		'SMTP_HOST',
		'SMTP_USER',
		'SMTP_PASS',
		'ORIGIN'
	];
	const missing = required.filter((key) => !env[key]);
	if (missing.length) throw new Error('Missing production settings: ' + missing.join(', '));
	if (!/^mysql:\/\//.test(env.DATABASE_URL ?? ''))
		throw new Error('DATABASE_URL must be a mysql:// MariaDB connection string.');
	if (
		(env.BETTER_AUTH_SECRET?.length ?? 0) < 32 ||
		// The published .env.example placeholder is long enough to pass the length check.
		env.BETTER_AUTH_SECRET?.startsWith('replace-with-') ||
		!/^[a-f0-9]{64}$/i.test(env.DATA_ENCRYPTION_KEY ?? '')
	)
		throw new Error('Invalid production encryption secrets.');
	if (!env.BETTER_AUTH_URL?.startsWith('https://') || env.ORIGIN !== env.BETTER_AUTH_URL)
		throw new Error('Production origin must match the HTTPS authentication origin.');
	if (env.MAIL_TRANSPORT === 'local' || env.LOCAL_STORAGE_DIR)
		throw new Error('Local mail and development storage must not be enabled in production.');
	const s3 = ['S3_ENDPOINT', 'S3_REGION', 'S3_BUCKET', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY'];
	const s3Set = s3.filter((key) => env[key]);
	if (env.STORAGE_DIR) {
		if (s3Set.length) throw new Error('Choose either STORAGE_DIR or S3_* storage, not both.');
		const dir = resolve(env.STORAGE_DIR);
		// Uploads are private: never inside the web root, where the web server would serve them.
		if (!isAbsolute(env.STORAGE_DIR) || dir.split(sep).includes('public_html'))
			throw new Error('STORAGE_DIR must be an absolute path outside public_html.');
	} else if (s3Set.length !== s3.length)
		throw new Error('Configure STORAGE_DIR or every S3_* setting for private uploads.');
	if (env.COMMUNITY_PHOTO_APPROVED !== 'true')
		throw new Error('Confirm editorial image permission or replace the image before launch.');
	if (env.LAUNCH_APPROVED !== 'true')
		throw new Error('Complete the deployment checklist and set LAUNCH_APPROVED=true.');
}
