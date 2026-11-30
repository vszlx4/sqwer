/*
 * Names from before the rename to squirble, read once so an existing copy keeps its settings, sign-in and data.
 * The old name appears only here, in app.html (browser keys, moved before any script runs) and in the tests of
 * this step (legacy.test.ts, e2e/legacy.spec.ts). No path aliases: shared with scripts/.
 */

const OLD_ENV = 'SQWER_';
const NEW_ENV = 'SQUIRBLE_';

/** Copies each old setting (an older `.env` or shell) to its new name when that is not set. Idempotent. */
export function adoptLegacyEnv(env: Record<string, string | undefined> = process.env): void {
	for (const [key, value] of Object.entries(env)) {
		if (key.startsWith(OLD_ENV) && value !== undefined) env[NEW_ENV + key.slice(OLD_ENV.length)] ??= value;
	}
}

/** The session cookie an older copy set: prefixed on HTTPS, plain on HTTP. */
export const legacySessionCookie = (https: boolean) => (https ? '__Host-sqwer_session' : 'sqwer_session');
/** Every session cookie name an older copy may have left, for removal. */
export const LEGACY_SESSION_COOKIES = ['__Host-sqwer_session', 'sqwer_session'] as const;

/** Database names an older copy made: the migration record, the restricted role and its row policy. */
export const LEGACY_DB = { migrations: 'sqwer_migrations', role: 'sqwer_app', policy: 'sqwer_app_access' } as const;
