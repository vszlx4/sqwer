<script lang="ts">
	import { qwertyAnsi, type Finger } from '@squirble/layouts';
	import Keyboard from '#lib/keyboard/Keyboard.svelte';
	import type { ZoneInfo } from '#lib/keyboard/types.ts';

	// Sample finger map: mostly standard, a few habits, some keys unmapped.
	const layout = qwertyAnsi('mac');
	const HABITS: Record<string, Finger> = { KeyC: 'li', KeyB: 'ri', KeyY: 'li', Comma: 'ri' };
	const PENDING = new Set(['KeyQ', 'KeyZ', 'Quote', 'Slash', 'Backquote', 'Minus', 'Equal', 'BracketLeft', 'BracketRight', 'Backslash', 'Digit0', 'Digit9']);

	const zoneMap = new Map<string, ZoneInfo>();
	layout.keys.forEach((k, i) => {
		if (!k.char || PENDING.has(k.code)) return;
		zoneMap.set(k.code, { finger: HABITS[k.code] ?? k.finger, strength: 0.55 + ((i * 37) % 45) / 100 });
	});
	zoneMap.set('ShiftLeft', { finger: 'lp', strength: 0.9 });
	const pendingKeys = new Set([...PENDING]);
	const selectedKey = 'KeyC';
</script>

<figure class="preview">
	<Keyboard {layout} {zoneMap} {pendingKeys} {selectedKey} label="Example finger map" />
	<figcaption>
		<span class="callout"><span class="mini">C</span> typed with the <b>left index finger</b> rather than the standard middle finger</span>
		<span class="note">Illustrative example</span>
	</figcaption>
</figure>

<style>
	.preview {
		display: flex;
		flex-direction: column;
		gap: var(--space-16);
	}
	figcaption {
		display: flex;
		justify-content: space-between;
		gap: var(--space-12);
		flex-wrap: wrap;
		font-size: var(--fs-14);
		color: var(--ink-2);
	}
	.callout {
		line-height: var(--lh-body);
	}
	.callout .mini {
		margin-right: var(--space-6);
	}
	.mini {
		display: inline-grid;
		place-items: center;
		min-width: 26px;
		height: 26px;
		border-radius: var(--radius);
		border: 1px solid var(--key-edge);
		border-bottom-width: 3px;
		background: var(--key);
		font-family: var(--font-mono);
		font-size: var(--fs-13);
		font-weight: var(--fw-semibold);
		color: var(--ink);
	}
	.note {
		color: var(--ink-3);
	}
</style>
