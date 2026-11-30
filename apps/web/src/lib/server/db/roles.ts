/*
 * Restricted app role (DATABASE_APP_ROLE, default `squirble_app`): row read/write only. No DDL, no RLS bypass,
 * no roles, no migration record writes. Shared with scripts/lib/db.mjs, so no path aliases.
 */

import { LEGACY_DB } from '../legacy.ts';

export type Query = (text: string, params?: unknown[]) => Promise<Record<string, unknown>[]>;

export const DEFAULT_APP_ROLE = 'squirble_app';
/** The record of applied migrations. */
export const MIGRATIONS_TABLE = 'squirble_migrations';
const POLICY = 'squirble_app_access';

// Names a copy made before the rename to squirble: renamed by renameLegacy, read by migrationsTable and resolveAppRole.
const LEGACY = LEGACY_DB;

/** Renames the migration record, policies and default role an older copy made. Owner connection; idempotent. */
export async function renameLegacy(query: Query): Promise<void> {
	const [t] = await query(
		`SELECT to_regclass('public.${LEGACY.migrations}') IS NOT NULL AS old, to_regclass('public.${MIGRATIONS_TABLE}') IS NOT NULL AS new`
	);
	if (t?.old && !t.new) await query(`ALTER TABLE public.${LEGACY.migrations} RENAME TO ${MIGRATIONS_TABLE}`);
	for (const { tablename } of await query('SELECT tablename FROM pg_policies WHERE schemaname = $1 AND policyname = $2', ['public', LEGACY.policy])) {
		await query(`ALTER POLICY ${LEGACY.policy} ON public."${String(tablename)}" RENAME TO ${POLICY}`);
	}
	const [r] = await query(
		'SELECT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = $1) AS old, EXISTS (SELECT 1 FROM pg_roles WHERE rolname = $2) AS new',
		[LEGACY.role, DEFAULT_APP_ROLE]
	);
	// Renaming a role needs CREATEROLE; without it resolveAppRole keeps using the old one.
	if (r?.old && !r.new) await query(`ALTER ROLE ${LEGACY.role} RENAME TO ${DEFAULT_APP_ROLE}`).catch(() => {});
}

/** The migration record this database has: the current table, or an older copy's when only it exists. */
export async function migrationsTable(query: Query): Promise<{ name: string; present: boolean }> {
	const [t] = await query(
		`SELECT to_regclass('public.${MIGRATIONS_TABLE}') IS NOT NULL AS new, to_regclass('public.${LEGACY.migrations}') IS NOT NULL AS old`
	);
	if (t?.new) return { name: MIGRATIONS_TABLE, present: true };
	if (t?.old) return { name: LEGACY.migrations, present: true };
	return { name: MIGRATIONS_TABLE, present: false };
}

/** The default role, or an older copy's when only it exists and could not be renamed. */
export async function resolveAppRole(query: Query, role: string): Promise<string> {
	if (role !== DEFAULT_APP_ROLE) return role;
	const [r] = await query(
		'SELECT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = $1) AS new, EXISTS (SELECT 1 FROM pg_roles WHERE rolname = $2) AS old',
		[DEFAULT_APP_ROLE, LEGACY.role]
	);
	return !r?.new && r?.old ? LEGACY.role : role;
}

/** The configured role, or null when switched off (DATABASE_APP_ROLE=none). */
export function appRoleName(env: Record<string, string | undefined> = process.env): string | null {
	const role = (env.DATABASE_APP_ROLE ?? DEFAULT_APP_ROLE).trim();
	if (!role || role === 'none') return null;
	if (!/^[a-z_][a-z0-9_]{0,62}$/.test(role)) throw new Error('DATABASE_APP_ROLE must be a plain lower-case role name.');
	return role;
}

/** Whether the connected user may manage the schema (superuser, or owner of the application tables). */
export async function canManageSchema(query: Query): Promise<boolean> {
	const [row] = await query(`SELECT r.rolsuper OR EXISTS (
			SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = 'users' AND tableowner = current_user
		) AS manage FROM pg_roles r WHERE r.rolname = current_user`);
	return row?.manage === true;
}

/**
 * Row access for the role only. RLS is on for every table without general policies (Supabase API roles see
 * nothing); one policy per table for this role, read-only on migrations. Idempotent; runs after every migration.
 */
export async function grantAppRole(query: Query, role: string): Promise<string[]> {
	if (!/^[a-z_][a-z0-9_]{0,62}$/.test(role)) throw new Error('DATABASE_APP_ROLE must be a plain lower-case role name.');
	const r = `"${role}"`;
	await query(`GRANT USAGE ON SCHEMA public TO ${r}`);
	await query(`GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${r}`);
	await query(`GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ${r}`);
	// The record of applied migrations is only read by the app, never changed by it.
	await query(`REVOKE INSERT, UPDATE, DELETE ON public.${MIGRATIONS_TABLE} FROM ${r}`);
	const tables = await query("SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename");
	const covered: string[] = [];
	for (const { tablename, rowsecurity } of tables) {
		const name = String(tablename);
		if (!/^[a-z_][a-z0-9_]*$/.test(name)) continue;
		// Every table keeps row-level security on, so Supabase's public API roles can never read it.
		if (rowsecurity !== true) await query(`ALTER TABLE public."${name}" ENABLE ROW LEVEL SECURITY`);
		const [{ present } = { present: false }] = await query(
			"SELECT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = $1 AND policyname = $2) AS present",
			[name, POLICY]
		);
		const command = name === MIGRATIONS_TABLE ? 'SELECT' : 'ALL';
		const check = command === 'ALL' ? ' WITH CHECK (true)' : '';
		if (!present) await query(`CREATE POLICY ${POLICY} ON public."${name}" FOR ${command} TO ${r} USING (true)${check}`);
		covered.push(name);
	}
	return covered;
}

/**
 * Creates the role (NOLOGIN, reached via SET ROLE), allows the connecting user to switch to it, grants row access.
 */
export async function ensureAppRole(query: Query, role: string): Promise<void> {
	if (!/^[a-z_][a-z0-9_]{0,62}$/.test(role)) throw new Error('DATABASE_APP_ROLE must be a plain lower-case role name.');
	const [{ exists } = { exists: false }] = await query('SELECT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = $1) AS exists', [role]);
	if (!exists) await query(`CREATE ROLE "${role}" NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT`);
	// PostgreSQL 16+ separates membership from the right to SET ROLE (Supabase's creator gets ADMIN only).
	const canSet = async () => {
		const sql = (privilege: string) => `SELECT r.rolsuper OR pg_has_role(current_user, $1, '${privilege}') AS ok FROM pg_roles r WHERE r.rolname = current_user`;
		const [row] = await query(sql('SET'), [role]).catch(() => query(sql('MEMBER'), [role]));
		return row?.ok === true;
	};
	if (!(await canSet())) {
		await query(`GRANT "${role}" TO CURRENT_USER WITH SET TRUE, INHERIT FALSE`).catch(() => query(`GRANT "${role}" TO CURRENT_USER`));
	}
	await grantAppRole(query, role);
}
