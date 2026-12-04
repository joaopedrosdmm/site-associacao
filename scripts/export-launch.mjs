// Packs a locally prepared launch database and its uploads for a host without shell access:
// launch.sql is imported in phpMyAdmin and uploads.zip is extracted into STORAGE_DIR.
// Usage: DATABASE_URL=mysql://…@127.0.0.1:…/associacao_launch STORAGE_DIR=… node scripts/export-launch.mjs <new private folder>
import 'dotenv/config';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmod, mkdir, readFile, realpath, stat, writeFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const source = new URL(process.env.DATABASE_URL ?? '');
const name = decodeURIComponent(source.pathname.slice(1));
if (name !== 'associacao_launch' || !['localhost', '127.0.0.1'].includes(source.hostname))
	throw new Error('Exporta apenas a base local associacao_launch.');
const uploads = process.env.STORAGE_DIR || process.env.LOCAL_STORAGE_DIR;
if (!uploads || !(await stat(uploads)).isDirectory())
	throw new Error('Indica a pasta dos ficheiros em STORAGE_DIR.');
const target = process.argv[2];
if (!target) throw new Error('Indica uma pasta privada nova, fora do repositório.');
const out = resolve(target);
const repo = await realpath(fileURLToPath(new URL('..', import.meta.url)));
if (out === repo || out.startsWith(repo + sep))
	throw new Error('A pasta de saída tem de ficar fora do repositório.');
// A new folder only: never overwrite an earlier export.
await mkdir(out, { recursive: false, mode: 0o700 });

const client = ['--host', source.hostname, '--port', source.port || '3306'];
client.push('--user', decodeURIComponent(source.username));
const env = { ...process.env, MYSQL_PWD: decodeURIComponent(source.password) };
// No DROP TABLE: importing twice fails instead of replacing a live database.
let dump = execFileSync(
	'mariadb-dump',
	[...client, '--single-transaction', '--skip-add-drop-table', '--no-create-db', name],
	{ env, maxBuffer: 512 * 1024 * 1024 }
).toString('utf8');
// mariadb-dump 11.4 starts with a sandbox-mode marker that older clients do not understand.
dump = dump.replace(/^\/\*M!999999\\- enable the sandbox mode \*\/ ?\r?\n/, '');
await writeFile(resolve(out, 'launch.sql'), dump, { mode: 0o600 });
execFileSync('zip', ['-qr', resolve(out, 'uploads.zip'), '.'], { cwd: uploads });
await chmod(resolve(out, 'uploads.zip'), 0o600);

const sums = [];
for (const file of ['launch.sql', 'uploads.zip']) {
	const hash = createHash('sha256').update(await readFile(resolve(out, file)));
	sums.push(`${hash.digest('hex')}  ${file}`);
}
await writeFile(resolve(out, 'SHA256SUMS'), sums.join('\n') + '\n', { mode: 0o600 });
console.log(`Exportado para ${out}: launch.sql, uploads.zip e SHA256SUMS.`);
