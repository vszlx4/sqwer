import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { describe, expect, it } from 'vitest';
import { migrate, schema, type Database } from './db/index.ts';
import { DEFAULT_APP_ROLE, ensureAppRole, MIGRATIONS_TABLE, migrationsTable, renameLegacy, resolveAppRole, type Query } from './db/roles.ts';
import { adoptLegacyEnv, LEGACY_DB, legacySessionCookie } from './legacy.ts';

// An older copy, from before the rename to squirble, keeps working after the upgrade.

describe('settings from an older copy', () => {
	it('adopts each old setting under its new name, without overriding a new one', () => {
		const env: Record<string, string | undefined> = { SQWER_DATA_DIR: '/old', SQWER_VOICE: 'skip', SQUIRBLE_VOICE: 'pause', OTHER: 'x' };
		adoptLegacyEnv(env);
		expect(env.SQUIRBLE_DATA_DIR).toBe('/old');
		expect(env.SQUIRBLE_VOICE).toBe('pause');
		expect(env.OTHER).toBe('x');
	});

	it('reads the old session cookie under its prefixed name on HTTPS only', () => {
		expect(legacySessionCookie(true).startsWith('__Host-')).toBe(true);
		expect(legacySessionCookie(false).startsWith('__Host-')).toBe(false);
	});
});

describe('a database made by an older copy', () => {
	const open = async () => {
		const pg = new PGlite();
		const query: Query = async (text, params = []) => (await pg.query<Record<string, unknown>>(text, params)).rows;
		const db = drizzle(pg, { schema }) as unknown as Database;
		return { pg, query, db };
	};

	it('renames the migration record, policies and role, then migrates as usual', async () => {
		const { query, db } = await open();
		// As an older copy left it: migrated and granted under the old names.
		await migrate(db);
		await ensureAppRole(query, LEGACY_DB.role);
		await query(`ALTER POLICY squirble_app_access ON public.users RENAME TO ${LEGACY_DB.policy}`);
		await query(`ALTER TABLE ${MIGRATIONS_TABLE} RENAME TO ${LEGACY_DB.migrations}`);
		const applied = (await query(`SELECT count(*)::int AS n FROM ${LEGACY_DB.migrations}`))[0]!.n;

		expect((await migrationsTable(query)).name).toBe(LEGACY_DB.migrations);
		await renameLegacy(query);
		expect(await migrationsTable(query)).toEqual({ name: MIGRATIONS_TABLE, present: true });
		expect((await query(`SELECT count(*)::int AS n FROM ${MIGRATIONS_TABLE}`))[0]!.n).toBe(applied);
		expect((await query('SELECT count(*)::int AS n FROM pg_policies WHERE policyname = $1', [LEGACY_DB.policy]))[0]!.n).toBe(0);
		expect((await query('SELECT count(*)::int AS n FROM pg_roles WHERE rolname = $1', [DEFAULT_APP_ROLE]))[0]!.n).toBe(1);
		expect(await resolveAppRole(query, DEFAULT_APP_ROLE)).toBe(DEFAULT_APP_ROLE);
		// Nothing is applied twice, and a second pass changes nothing.
		await migrate(db);
		expect((await query(`SELECT count(*)::int AS n FROM ${MIGRATIONS_TABLE}`))[0]!.n).toBe(applied);
		await renameLegacy(query);
	});

	it('keeps reading the old record and role when they could not be renamed', async () => {
		const { query, db } = await open();
		await migrate(db);
		await query(`ALTER TABLE ${MIGRATIONS_TABLE} RENAME TO ${LEGACY_DB.migrations}`);
		await query(`CREATE ROLE ${LEGACY_DB.role} NOLOGIN`);
		// No rename: the up-to-date check reads the old record, and the old role stands in for the new default.
		await expect(migrate(db)).resolves.toBeUndefined();
		expect(await resolveAppRole(query, DEFAULT_APP_ROLE)).toBe(LEGACY_DB.role);
		expect(await resolveAppRole(query, 'custom_role')).toBe('custom_role');
	});
});
