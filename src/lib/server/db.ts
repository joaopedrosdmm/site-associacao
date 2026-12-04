import 'dotenv/config';
import mysql from 'mysql2/promise';
import { drizzle } from 'drizzle-orm/mysql2';
import * as schema from './schema';
/** A separate pool, for tests that must not share (and close) the application's pool. */
export function connect() {
	// Datetime columns hold UTC; the session time zone keeps NOW() and defaults in UTC too.
	const pool = mysql.createPool({
		uri: process.env.DATABASE_URL,
		connectionLimit: 10,
		connectTimeout: 5000,
		timezone: 'Z'
	});
	pool.on('connection', (connection) => {
		connection.query("SET time_zone='+00:00'");
	});
	return { pool, db: drizzle(pool, { schema, mode: 'default' }) };
}
export const { pool, db } = connect();
export const MAINTENANCE_LOCK = 'associacao-maintenance';
type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
/** Runs `work` in one transaction while holding the maintenance lock shared by migrations,
 * seeds and imports. The lock is released only after the commit or rollback. */
export async function withMaintenanceLock<T>(work: (tx: Transaction) => Promise<T>) {
	const connection = await pool.getConnection();
	try {
		const [[{ ok }]] = (await connection.query('SELECT GET_LOCK(?, 30) AS ok', [
			MAINTENANCE_LOCK
		])) as unknown as [[{ ok: number | null }]];
		if (ok !== 1) throw new Error('Outra manutenção está a decorrer; tenta novamente.');
		try {
			return await drizzle(connection, { schema, mode: 'default' }).transaction(work);
		} finally {
			await connection.query('DO RELEASE_LOCK(?)', [MAINTENANCE_LOCK]);
		}
	} finally {
		connection.release();
	}
}
