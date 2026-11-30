import { expect, test, type Page } from '@playwright/test';

/** Types the visible words until the test finishes. */
async function typeUntilDone(page: Page, done: () => Promise<boolean>) {
	while (!(await done())) {
		const words = await page.$$eval('[data-word]', (els) =>
			els.filter((e) => !e.querySelector('.correct, .incorrect')).slice(0, 8).map((e) => e.textContent ?? '')
		);
		if (!words.length) break;
		await page.keyboard.type(words.join(' ') + ' ', { delay: 25 });
	}
}

test.beforeEach(async ({ page }) => {
	await page.goto('/');
	await page.evaluate(
		() =>
			new Promise((r) => {
				const req = indexedDB.deleteDatabase('squirble');
				req.onsuccess = req.onerror = req.onblocked = () => r(null);
			})
	);
});

test('getting started leads a typist through the placement test to a recommended chapter', async ({ page }) => {
	test.setTimeout(120_000);
	await page.goto('/start');
	await page.getByRole('button', { name: /I type, but not properly/ }).click();
	await expect(page.getByRole('heading', { name: 'One minute of typing shows your level' })).toBeVisible();
	await page.getByRole('link', { name: 'Take the placement test' }).click();
	await expect(page).toHaveURL(/\/practice\/test\/placement$/);
	await expect(page.getByText('Establishes your starting speed')).toBeVisible();

	await page.getByTestId('typing-input').focus();
	await typeUntilDone(page, async () => (await page.getByTestId('result-wpm').count()) > 0);

	await expect(page.getByRole('heading', { name: 'What this result shows' })).toBeVisible();
	// The result now points into the course, at the chapter the placement recommends.
	await expect(page.locator('section.next').getByRole('link', { name: /^Start lesson \d+/ })).toBeVisible();

	await page.goto('/practice');
	const card = page.getByRole('article').filter({ has: page.getByRole('heading', { name: 'Placement test' }) });
	await expect(card.getByText('Attempts')).toBeVisible();

	await page.goto('/start');
	await expect(page.getByRole('heading', { name: /^Begin at chapter \d+/ })).toBeVisible();

	await page.goto('/account/history');
	await page.getByRole('row').nth(1).getByRole('link').click();
	await expect(page.getByRole('heading', { name: 'Placement test' })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Play the replay' })).toBeVisible();
});

test('the old journey address leads to getting started', async ({ page }) => {
	await page.goto('/journey');
	await expect(page).toHaveURL(/\/start$/);
});

test('old addresses lead to their new place', async ({ request }) => {
	for (const [from, to] of [
		['/exams', '/practice'],
		['/play/listen', '/practice/play/listen'],
		['/map/session', '/practice/finger-map/session'],
		['/history', '/account/history'],
		['/practice/history/abc', '/account/history/abc'],
		['/admin/analytics?range=7d', '/account/admin/analytics?range=7d'],
		['/test?exam=competitive', '/competitive/test'],
		['/about', '/how-it-works']
	]) {
		const res = await request.get(from!, { maxRedirects: 0 });
		expect(res.status(), from).toBe(308);
		expect(res.headers().location, from).toBe(to);
	}
});

const CORE: [string, string][] = [
	['KeyQ', 'lp'], ['KeyA', 'lp'], ['KeyZ', 'lp'], ['KeyW', 'lr'], ['KeyS', 'lr'], ['KeyX', 'lr'],
	['KeyE', 'lm'], ['KeyD', 'lm'], ['KeyC', 'lm'], ['KeyR', 'li'], ['KeyF', 'li'], ['KeyV', 'li'],
	['KeyT', 'li'], ['KeyG', 'li'], ['KeyB', 'li'], ['KeyY', 'ri'], ['KeyH', 'ri'], ['KeyN', 'ri'],
	['KeyU', 'ri'], ['KeyJ', 'ri'], ['KeyM', 'ri'], ['KeyI', 'rm'], ['KeyK', 'rm'], ['Comma', 'rm'],
	['KeyO', 'rr'], ['KeyL', 'rr'], ['Period', 'rr'], ['KeyP', 'rp'], ['Semicolon', 'rp'], ['Quote', 'rp'],
	['Slash', 'rp'], ['Space', 'rt']
];

/** Stores a complete finger map, as if the typist had mapped every core key three times. */
async function seedFingerMap(page: Page, map: [string, string][]) {
	await page.evaluate(async (core) => {
		const observations = core.flatMap(([code, finger], i) =>
			[0, 1, 2].map((n) => ({ code, prev: null, next: null, finger, at: i * 10 + n + 1 }))
		);
		await new Promise((resolve, reject) => {
			const open = indexedDB.open('squirble', 1);
			open.onupgradeneeded = () => open.result.createObjectStore('kv');
			open.onsuccess = () => {
				const tx = open.result.transaction('kv', 'readwrite');
				tx.objectStore('kv').put(observations, 'finger-observations');
				tx.oncomplete = () => {
					open.result.close();
					resolve(null);
				};
				tx.onerror = () => reject(tx.error);
			};
		});
	}, map);
	await page.reload();
}

test('the finger speed assessment unlocks with a mapped finger map and shows per-finger results', async ({ page }) => {
	test.setTimeout(180_000);
	await page.goto('/practice/finger-speed');
	await expect(page.getByText('Your finger map is not ready yet')).toBeVisible();

	await seedFingerMap(page, CORE);

	await page.getByRole('button', { name: 'Begin the assessment' }).click();
	for (let stage = 1; stage <= 4; stage++) {
		await expect(page.getByText(`Stage ${stage} of 4`)).toBeVisible();
		const deadline = Date.now() + 22_000;
		while (Date.now() < deadline && (await page.getByText(`Stage ${stage} of 4`).count())) {
			const words = await page.$$eval('[data-word]', (els) =>
				els.filter((e) => !e.querySelector('.correct, .incorrect')).slice(0, 4).map((e) => e.textContent ?? '')
			);
			await page.keyboard.type(words.join(' ') + ' ', { delay: 30 });
		}
		if (stage < 4) await page.getByRole('button', { name: `Continue to stage ${stage + 1}` }).click();
	}

	await expect(page.getByRole('heading', { name: 'Your finger speed results' })).toBeVisible();
	await expect(page.getByRole('heading', { name: 'What this assessment shows' })).toBeVisible();
	await expect(page.getByRole('table', { name: 'Left hand' })).toBeVisible();
	await expect(page.getByRole('rowheader', { name: /Little finger/ }).first()).toBeVisible();
});

test('the finger speed assessment skips stages for fingers the map does not use', async ({ page }) => {
	await page.goto('/practice/finger-speed');
	// This typist presses the ring-finger keys with their middle fingers.
	await seedFingerMap(
		page,
		CORE.map(([code, finger]) => [code, finger === 'lr' ? 'lm' : finger === 'rr' ? 'rm' : finger])
	);
	await expect(page.getByText('It consists of three stages')).toBeVisible();
	await expect(page.getByText(/does not use your ring fingers for any letter/)).toBeVisible();

	await page.getByRole('button', { name: 'Begin the assessment' }).click();
	await expect(page.getByText('Stage 1 of 3')).toBeVisible();
	expect(await page.locator('[data-word]').count()).toBeGreaterThan(10);
});
