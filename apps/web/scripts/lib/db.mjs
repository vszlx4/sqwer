// CLI database access, same rules as src/lib/server/db: DATABASE_URL (+ DATABASE_CA_FILE) or embedded
// database in SQUIRBLE_DATA_DIR. Reads .env unless SQUIRBLE_ENV_FILE=none.
import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { adoptLegacyEnv } from '../../src/lib/server/legacy.ts';

const APP_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function loadEnv() {
	adoptLegacyEnv();
	if (process.env.SQUIRBLE_ENV_FILE === 'none') return;
	const file = path.join(APP_DIR, '.env');
	if (!existsSync(file)) return;
	const before = { ...process.env };
	process.loadEnvFile(file);
	Object.assign(process.env, before);
	adoptLegacyEnv();
	const ca = process.env.DATABASE_CA_FILE;
	if (ca && !path.isAbsolute(ca)) process.env.DATABASE_CA_FILE = path.join(APP_DIR, ca);
}

/**
 * Opens the database: `{ query, close }`. `migrate`: apply pending migrations (owner role).
 * `owner`: use MIGRATION_DATABASE_URL when set.
 */
export async function open({ migrate: apply = false, owner = false } = {}) {
	loadEnv();
	const url = ((owner && process.env.MIGRATION_DATABASE_URL?.trim()) || process.env.DATABASE_URL?.trim()) || undefined;
	let query, close, transaction;
	if (url) {
		const { default: pg } = await import('pg');
		const host = new URL(url).hostname;
		const local = ['localhost', '127.0.0.1', '::1', '[::1]'].includes(host);
		const caFile = process.env.DATABASE_CA_FILE?.trim();
		const ssl = local ? false : { rejectUnauthorized: true, ...(caFile ? { ca: readFileSync(caFile, 'utf8') } : {}) };
		const pool = new pg.Pool({ connectionString: url, max: 1, ssl });
		query = async (text, params = []) => (await pool.query(text, params)).rows;
		transaction = async (fn) => {
			const client = await pool.connect();
			try {
				await client.query('BEGIN');
				await fn(async (text, params = []) => (await client.query(text, params)).rows);
				await client.query('COMMIT');
			} catch (e) {
				await client.query('ROLLBACK');
				throw e;
			} finally {
				client.release();
			}
		};
		close = () => pool.end();
	} else {
		const { PGlite } = await import('@electric-sql/pglite');
		const dir = path.join(path.resolve(APP_DIR, process.env.SQUIRBLE_DATA_DIR ?? '.data'), 'pglite');
		mkdirSync(dir, { recursive: true });
		const db = new PGlite(dir);
		query = async (text, params = []) => (await db.query(text, params)).rows;
		transaction = (fn) => db.transaction((tx) => fn(async (text, params = []) => (await tx.query(text, params)).rows));
		close = () => db.close();
	}
	// Names an older copy made before the rename to squirble: renamed where this connection owns the schema.
	if (apply || !url) await renameLegacy(query);
	const applied = await migrate(query, transaction, apply, !!url);
	return { query, close, applied };
}

/** Read-only check first, as in the app (src/lib/server/db/index.ts); returns the migrations applied. */
async function migrate(query, transaction, apply, server) {
	const { name: table, present } = await migrationsTable(query);
	const done = new Set(present ? (await query(`SELECT name FROM ${table}`)).map((r) => r.name) : []);
	const dir = path.join(APP_DIR, 'drizzle');
	const pending = readdirSync(dir)
		.filter((f) => f.endsWith('.sql') && !done.has(f))
		.sort();
	if (!pending.length) return [];
	// The embedded database is only ever used by this app, so it is kept up to date automatically.
	if (!apply && server) {
		throw new Error(`The database schema is out of date (${pending.length} pending). Run \`npm run db:migrate -w web\` first.`);
	}
	if (!present) {
		await query(`CREATE TABLE IF NOT EXISTS ${table} (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`);
		await query(`ALTER TABLE ${table} ENABLE ROW LEVEL SECURITY`);
	}
	for (const name of pending) {
		const statements = readFileSync(path.join(dir, name), 'utf8')
			.split('--> statement-breakpoint')
			.map((s) => s.trim())
			.filter(Boolean);
		await transaction(async (tx) => {
			for (const statement of statements) await tx(statement);
			await tx(`INSERT INTO ${table} (name) VALUES ($1)`, [name]);
		});
	}
	return pending;
}

// The restricted application role, shared with the app.
export { appRoleName, ensureAppRole, grantAppRole, resolveAppRole } from '../../src/lib/server/db/roles.ts';
import { migrationsTable, renameLegacy } from '../../src/lib/server/db/roles.ts';
