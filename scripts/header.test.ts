import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// The navbar follows the surface under it: frosted near-black over dark parts, plain solid over light ones (v2).
const SRC = fileURLToPath(new URL('../apps/web/src', import.meta.url));
const HEADER = join(SRC, 'lib/site/SiteHeader.svelte');

function files(dir: string): string[] {
	return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
		const path = join(dir, e.name);
		if (e.isDirectory()) return e.name === 'assets' ? [] : files(path);
		return /\.(svelte|ts|css)$/.test(e.name) ? [path] : [];
	});
}

describe('site header', () => {
	it('is frosted over the first section and plain solid past it', () => {
		const css = readFileSync(HEADER, 'utf8');
		// The frost and the shade come from the header tokens only.
		expect(css).toMatch(/background: var\(--header-glass\);/);
		expect(css).toMatch(/box-shadow: var\(--header-shade\);/);
		// Past the first section: a solid token and nothing else.
		const solid = css.match(/\[data-solid\] \.bar \{([^}]*)\}/)?.[1] ?? '';
		expect(solid).toMatch(/background: var\(--header-solid\);/);
		expect(solid).toMatch(/box-shadow: none;/);
		expect(solid).toMatch(/(^|\s)backdrop-filter: none;/);
		// Every background in the header is a plain token, never a literal or a mix.
		const backgrounds = [...css.matchAll(/^\s*background(?:-color)?:\s*([^;]+);/gm)].map((m) => m[1]!.trim());
		expect(backgrounds.length).toBeGreaterThan(0);
		for (const value of backgrounds) expect(value).toMatch(/^var\(--[a-z0-9-]+\)$/);
	});

	it('has no glass component left to bring back', () => {
		expect(existsSync(join(SRC, 'lib/bits/GlassSurface.svelte'))).toBe(false);
		const users = files(SRC).filter((f) => /GlassSurface|--glass-/.test(readFileSync(f, 'utf8')));
		expect(users.map((f) => relative(SRC, f))).toEqual([]);
	});
});
