import 'dotenv/config';
import mysql from 'mysql2/promise';
import { readFile } from 'node:fs/promises';
// MariaDB commits DDL implicitly, so each migration must be idempotent; the named lock
// keeps concurrent runs (and seeds/imports sharing it) apart.
const client = await mysql.createConnection({
	uri: process.env.DATABASE_URL,
	multipleStatements: true,
	timezone: 'Z'
});
const lock = 'associacao-maintenance';
try {
	await client.query("SET time_zone='+00:00'");
	const [[{ ok }]] = /** @type {[[{ ok: number | null }]]} */ (
		/** @type {unknown} */ (await client.query('SELECT GET_LOCK(?, 30) AS ok', [lock]))
	);
	if (ok !== 1) throw new Error('Outra manutenção está a decorrer; tenta novamente.');
	await client.query(
		'CREATE TABLE IF NOT EXISTS schema_migrations(name varchar(64) PRIMARY KEY, applied_at datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3))'
	);
	for (const name of ['0001.sql']) {
		const [existing] = /** @type {[unknown[]]} */ (
			/** @type {unknown} */ (
				await client.query('SELECT 1 FROM schema_migrations WHERE name=?', [name])
			)
		);
		if (existing.length) continue;
		await client.query(
			await readFile(new URL('../src/lib/server/migrations/' + name, import.meta.url), 'utf8')
		);
		await client.query('INSERT INTO schema_migrations(name) VALUES(?)', [name]);
	}
	console.log('Database migration complete.');
} finally {
	await client.end();
}
