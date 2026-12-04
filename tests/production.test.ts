import { describe, it, expect } from 'vitest';
import { validateProduction } from '../scripts/production-config.mjs';
const env = {
	DATABASE_URL: 'mysql://associacao:secret@localhost:3306/associacao',
	BETTER_AUTH_URL: 'https://example.org',
	BETTER_AUTH_SECRET: 'x'.repeat(40),
	DATA_ENCRYPTION_KEY: 'a'.repeat(64),
	MAIL_FROM: 'site@example.org',
	SMTP_HOST: 'mail.example.org',
	SMTP_USER: 'site@example.org',
	SMTP_PASS: 'test',
	STORAGE_DIR: '/home/associacao/associacao-data/uploads',
	ORIGIN: 'https://example.org',
	LAUNCH_APPROVED: 'true',
	COMMUNITY_PHOTO_APPROVED: 'true'
};
const s3 = {
	S3_ENDPOINT: 'https://s3.fr-par.scw.cloud',
	S3_REGION: 'fr-par',
	S3_BUCKET: 'test',
	S3_ACCESS_KEY_ID: 'test',
	S3_SECRET_ACCESS_KEY: 'test'
};
describe('production startup', () => {
	it('accepts disk storage with SMTP', () => expect(() => validateProduction(env)).not.toThrow());
	it('accepts complete S3 storage instead of disk', () =>
		expect(() => validateProduction({ ...env, STORAGE_DIR: '', ...s3 })).not.toThrow());
	it.each([
		'DATABASE_URL',
		'BETTER_AUTH_SECRET',
		'DATA_ENCRYPTION_KEY',
		'SMTP_HOST',
		'SMTP_PASS',
		'MAIL_FROM',
		'ORIGIN'
	])('fails closed without %s', (key) =>
		expect(() => validateProduction({ ...env, [key]: '' })).toThrow()
	);
	it('rejects the example secret from .env.example', () =>
		expect(() =>
			validateProduction({
				...env,
				BETTER_AUTH_SECRET: 'replace-with-at-least-32-random-characters'
			})
		).toThrow());
	it('requires a MariaDB connection string', () =>
		expect(() =>
			validateProduction({ ...env, DATABASE_URL: 'postgresql://localhost/associacao' })
		).toThrow());
	it('requires one complete, private storage choice', () => {
		expect(() => validateProduction({ ...env, STORAGE_DIR: '' })).toThrow();
		expect(() => validateProduction({ ...env, STORAGE_DIR: '', ...s3, S3_BUCKET: '' })).toThrow();
		expect(() => validateProduction({ ...env, ...s3 })).toThrow();
		expect(() => validateProduction({ ...env, STORAGE_DIR: 'associacao-data/uploads' })).toThrow();
		expect(() =>
			validateProduction({ ...env, STORAGE_DIR: '/home/associacao/public_html/uploads' })
		).toThrow();
	});
	it('rejects development storage and local mail', () => {
		expect(() => validateProduction({ ...env, LOCAL_STORAGE_DIR: '.local' })).toThrow();
		expect(() => validateProduction({ ...env, MAIL_TRANSPORT: 'local' })).toThrow();
	});
	it('requires HTTPS, matching origin and launch approval', () => {
		expect(() => validateProduction({ ...env, ORIGIN: 'http://example.org' })).toThrow();
		expect(() => validateProduction({ ...env, LAUNCH_APPROVED: '' })).toThrow();
		expect(() => validateProduction({ ...env, COMMUNITY_PHOTO_APPROVED: '' })).toThrow();
	});
});
