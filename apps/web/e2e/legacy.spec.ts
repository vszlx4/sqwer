import { expect, test } from '@playwright/test';

// An older copy, from before the rename to squirble: its saved keys move to the new names on the first page load
// (app.html), and its session cookie is read once and moved (hooks.server.ts, lib/server/legacy.ts).
const OLD = 'sqwer';

test('saved settings from an older copy move to their new names', async ({ page }) => {
	await page.goto('/');
	await page.evaluate((old) => {
		localStorage.setItem(`${old}:theme`, 'dark');
		localStorage.setItem('squirble:sound', 'kept');
		localStorage.setItem(`${old}:sound`, 'older');
	}, OLD);
	await page.reload();
	const keys = await page.evaluate(() => ({ ...localStorage }));
	expect(keys['squirble:theme']).toBe('dark');
	// A value already saved under the new name wins.
	expect(keys['squirble:sound']).toBe('kept');
	expect(Object.keys(keys).filter((k) => k.startsWith(`${OLD}:`))).toEqual([]);
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('an older session cookie is dropped once read', async ({ page, context }) => {
	await context.addCookies([{ name: `${OLD}_session`, value: 'not-a-session', url: 'http://localhost:4321' }]);
	await page.goto('/');
	const names = (await context.cookies()).map((c) => c.name);
	expect(names).not.toContain(`${OLD}_session`);
	await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
});
