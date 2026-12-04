import 'dotenv/config';
import mysql from 'mysql2/promise';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { mkdir, readFile } from 'node:fs/promises';
// Never restore over a source database. Only synthetic E2E data is accepted.
const source = new URL(process.env.DATABASE_URL ?? '');
if (source.pathname !== '/associacao_e2e' || !['localhost', '127.0.0.1'].includes(source.hostname))
	throw new Error('Recovery smoke test requires local associacao_e2e.');
const output = process.env.RECOVERY_OUTPUT_DIR;
if (!output) throw new Error('Set RECOVERY_OUTPUT_DIR to an approved support directory.');
await mkdir(output, { recursive: true });
const target = 'associacao_recovery_' + Date.now();
const backup = resolve(output, target + '.sql');
// Credentials travel in the environment, not on the command line.
const client = [
	'--host',
	source.hostname,
	'--port',
	source.port || '3306',
	'--user',
	decodeURIComponent(source.username)
];
const options = {
	stdio: 'pipe',
	env: { ...process.env, MYSQL_PWD: decodeURIComponent(source.password) }
};
const admin = await mysql.createConnection({ uri: source.href });
await admin.query(`CREATE DATABASE \`${target}\``);
try {
	execFileSync(
		'mariadb-dump',
		[...client, '--single-transaction', '--routines', '--result-file', backup, 'associacao_e2e'],
		options
	);
	execFileSync('mariadb', [...client, target], { ...options, input: await readFile(backup) });
	const restored = await mysql.createConnection({ uri: new URL('/' + target, source).href });
	try {
		for (const table of ['auth_user', 'administrators', 'applications', 'contents', 'uploads']) {
			const [[a], [b]] = await Promise.all([
				admin.query(`SELECT count(*) AS n FROM associacao_e2e.${table}`).then(([rows]) => rows),
				restored.query(`SELECT count(*) AS n FROM ${table}`).then(([rows]) => rows)
			]);
			if (Number(a.n) !== Number(b.n)) throw new Error('Restoration mismatch: ' + table);
			console.log(table + ': ' + b.n + ' rows restored');
		}
	} finally {
		await restored.end();
	}
	console.log('Recovery verified in a separate disposable database. Source unchanged.');
} finally {
	await admin.query(`DROP DATABASE \`${target}\``);
	await admin.end();
}
