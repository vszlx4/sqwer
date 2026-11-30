<script lang="ts">
	import { claimTyping, releaseFocus } from '#lib/ui/typing-focus.ts';
	import { onDestroy, untrack } from 'svelte';
	import { COURSE_WORDS, ENGLISH_WORDS, EXAM_WORDS } from '@squirble/content';
	import { pressesFor, qwertyAnsi } from '@squirble/layouts';
	import Keyboard from '#lib/keyboard/Keyboard.svelte';
	import { resolvedPlatform } from '#lib/settings.svelte.ts';
	import { LANE_NOTES, tone } from '#lib/voice/audio.svelte.ts';
	import { keyName } from '../catalog.ts';
	import { seeded } from '../generate.ts';
	import type { StepResult } from '../types.ts';
	import Icon from '#lib/ui/Icon.svelte';
	import GameFrame from './GameFrame.svelte';

	/**
	 * Echo: keys light in sequence, type it back; one key more per round. Sequences are real words from taught
	 * keys (two short words if needed); letterless pools use random keys.
	 */
	interface Props {
		pool: string;
		start: number;
		target: number;
		/** How long each letter stays lit before it fades, in milliseconds. */
		showMs?: number;
		/** Words to choose from instead of the everyday vocabulary, for example a difficulty tier. */
		words?: readonly string[];
		oncomplete: (r: StepResult) => void;
	}
	let { pool, start, target, showMs = 1100, words, oncomplete }: Props = $props();
	/** How long a letter takes to fade out. */
	const FADE = 350;

	const LIVES = 5;
	const layout = qwertyAnsi(resolvedPlatform());
	const rand = seeded(Date.now() % 100000);
	const keys = untrack(() => [...new Set([...pool])].filter((c) => c.trim()));
	const SOUND_KEY = 'squirble:sound';
	let sound = $state(true);
	try {
		sound = localStorage.getItem(SOUND_KEY) !== 'off';
	} catch {
		// Storage unavailable: sound stays on.
	}
	function toggleSound() {
		sound = !sound;
		try {
			localStorage.setItem(SOUND_KEY, sound ? 'on' : 'off');
		} catch {
			// Storage unavailable: the choice lasts for this visit.
		}
	}

	let length = $state(untrack(() => start));
	let sequence = $state<string[]>([]);
	let mode = $state<'idle' | 'showing' | 'answering' | 'between'>('idle');
	let shown = $state<number>(-1);
	let fading = $state<number>(-1);
	let typed = $state(0);
	let lives = $state(LIVES);
	let correct = $state(0);
	let presses = $state(0);
	let over = $state<{ won: boolean; text: string } | null>(null);
	let paused = $state(false);
	let message = $state('');
	let flash = $state<{ ok: string | null; error: string | null }>({ ok: null, error: null });
	let timers: ReturnType<typeof setTimeout>[] = [];
	onDestroy(() => timers.forEach(clearTimeout));
	const later = (fn: () => void, ms: number) => timers.push(setTimeout(fn, ms));

	const codeOf = (k: string) => pressesFor(layout, k).at(-1)?.code ?? '';
	const highlight = $derived(mode === 'showing' && shown >= 0 ? new Set([codeOf(sequence[shown]!)]) : new Set<string>());
	const rounds = $derived(target - start + 1);
	const progress = $derived((length - start) / rounds);

	/** Everyday words that use only this step's keys, the most common first. */
	const vocabulary = untrack(() => {
		const allowed = new Set(keys);
		const source = words?.length ? words : [...EXAM_WORDS, ...ENGLISH_WORDS, ...COURSE_WORDS];
		const all = [...new Set(source.map((w) => w.toLowerCase()))];
		return all.filter((w) => w.length >= 2 && /^[a-z]+$/.test(w) && [...w].every((c) => allowed.has(c)));
	});
	const used = new Set<string>();
	const pick = <T,>(list: T[]) => list[Math.floor(rand() * list.length)];

	/** A word of exactly n letters, or two words that together have n letters; null when none exist. */
	function wordOf(n: number): string | null {
		const fresh = (w: string) => !used.has(w);
		const exact = vocabulary.filter((w) => w.length === n);
		const one = pick(exact.filter(fresh)) ?? pick(exact);
		if (one) return one;
		const pairs: string[] = [];
		for (const a of vocabulary) {
			if (a.length >= n - 1) continue;
			for (const b of vocabulary) if (b !== a && a.length + b.length === n) pairs.push(a + b);
			if (pairs.length > 200) break;
		}
		return pick(pairs.filter(fresh)) ?? pick(pairs) ?? null;
	}

	function compose(n: number): string[] {
		const word = vocabulary.length ? wordOf(n) : null;
		if (word) {
			used.add(word);
			return [...word];
		}
		const out: string[] = [];
		for (let i = 0; i < n; i++) {
			let k = keys[Math.floor(rand() * keys.length)]!;
			if (k === out[i - 1] && keys.length > 1) k = keys[(keys.indexOf(k) + 1) % keys.length]!;
			out.push(k);
		}
		return out;
	}

	/** Shows the sequence one key at a time, each fading before the next. */
	function play(fresh: boolean) {
		if (fresh) sequence = compose(length);
		mode = 'showing';
		message = 'Watch';
		typed = 0;
		shown = -1;
		fading = -1;
		const step = showMs + FADE + 150;
		const lead = 500;
		sequence.forEach((k, i) => {
			later(() => {
				fading = -1;
				shown = i;
				if (sound) tone(LANE_NOTES[keys.indexOf(k) % LANE_NOTES.length]!);
			}, lead + i * step);
			later(() => {
				shown = -1;
				fading = i;
			}, lead + i * step + showMs);
		});
		later(() => {
			fading = -1;
			mode = 'answering';
			message = 'Your turn';
		}, lead + sequence.length * step);
	}

	function blink(kind: 'ok' | 'error', code: string) {
		flash = { ok: kind === 'ok' ? code : null, error: kind === 'error' ? code : null };
		later(() => (flash = { ok: null, error: null }), 200);
	}

	function end(won: boolean) {
		mode = 'idle';
		const text = won ? `Sequences of up to ${target} keys repeated from memory.` : `Reached ${length - 1 >= start ? length - 1 : 0} keys; the goal was ${target}.`;
		over = { won, text };
		later(() => oncomplete({ passed: won, accuracy: presses ? (correct / presses) * 100 : 0, summary: text }), 1100);
	}

	// While this is on screen it has the keyboard: clicks never leave focus on a button.
	$effect(() => claimTyping({ focus: releaseFocus }));

	function onkeydown(e: KeyboardEvent) {
		if (mode !== 'answering' || over || paused || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
		if ((e.target as HTMLElement | null)?.closest('button, a, input')) return;
		if (e.key.length !== 1 || e.key === ' ') return;
		e.preventDefault();
		presses++;
		const expected = sequence[typed]!;
		if (e.key === expected) {
			correct++;
			typed++;
			blink('ok', codeOf(expected));
			if (sound) tone(LANE_NOTES[keys.indexOf(expected) % LANE_NOTES.length]!);
			if (typed === sequence.length) {
				mode = 'between';
				message = 'Correct';
				if (length >= target) return end(true);
				length++;
				later(() => play(true), 750);
			}
		} else {
			blink('error', codeOf(e.key) || codeOf(expected));
			lives--;
			mode = 'between';
			if (lives <= 0) return end(false);
			message = 'Not quite. Watch again';
			later(() => play(false), 1000);
		}
	}

	function pause() {
		paused = true;
		timers.forEach(clearTimeout);
		timers = [];
	}
	function resume() {
		paused = false;
		play(false);
	}
</script>

<svelte:window {onkeydown} />

<GameFrame
	title="Echo"
	icon="repeat"
	how={vocabulary.length ? 'The letters of a word light up one at a time, each fading before the next. When the last has faded, type the word from memory. Each correct round makes the word one letter longer.' : 'Keys light up one at a time, each fading before the next. When the last has faded, type them from memory. Each correct round adds one more key.'}
	goal={`Repeat a sequence of ${target} keys`}
	{progress}
	status={`${Math.min(length, target)} keys`}
	lives={{ left: lives, total: LIVES }}
	{over}
	{paused}
	onstart={() => play(true)}
	onpause={pause}
	onresume={resume}
	height={380}
>
	<div class="echo">
		<button type="button" class="sound" onclick={toggleSound} aria-pressed={sound}>
			<Icon name={sound ? 'volume' : 'mute'} size={15} /> Sound {sound ? 'on' : 'off'}
		</button>
		<p class="message" class:turn={mode === 'answering'} aria-live="polite">{message || ' '}</p>
		<ol class="slots" aria-label={`Sequence of ${sequence.length} keys`}>
			{#each sequence as k, i (i)}
				<li class:filled={(mode === 'answering' || mode === 'between') && i < typed} class:lit={mode === 'showing' && i === shown} class:fading={mode === 'showing' && i === fading}>
					{#if (mode === 'showing' && (i === shown || i === fading)) || ((mode === 'answering' || mode === 'between') && i < typed)}{keyName(k).length === 1 ? keyName(k) : k}{/if}
				</li>
			{/each}
		</ol>
		<div class="board">
			<Keyboard {layout} {highlight} okKey={flash.ok} errorKey={flash.error} label="Keyboard showing the sequence" />
		</div>
	</div>
</GameFrame>

<style>
	.echo {
		position: relative;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: var(--space-16);
		padding: var(--space-24) var(--space-20) var(--space-20);
	}
	.sound {
		position: absolute;
		top: 12px;
		right: 12px;
		display: inline-flex;
		align-items: center;
		gap: var(--space-6);
		padding: var(--space-6) var(--space-10);
		border-radius: var(--radius);
		border: 1px solid var(--line-strong);
		background: var(--bg);
		color: var(--ink-2);
		font: inherit;
		font-size: var(--fs-13);
		cursor: pointer;
		transition: border-color var(--dur-fast) var(--ease-out);
	}
	.sound:hover {
		border-color: var(--ink);
		color: var(--ink);
	}
	.sound:focus-visible {
		outline: 2px solid var(--ink);
		outline-offset: 2px;
	}
	.message {
		font-family: var(--font-serif);
		font-size: var(--fs-28);
		color: var(--ink-2);
		min-height: 1.3em;
		transition: color var(--dur-base) var(--ease-out);
	}
	.message.turn {
		color: var(--ink);
	}
	.slots {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: var(--space-8);
		min-height: 48px;
	}
	.slots li {
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		border-radius: var(--radius);
		border: 1px dashed var(--line-strong);
		font-family: var(--font-mono);
		font-size: var(--fs-20);
		font-weight: var(--fw-semibold);
		transition:
			background-color var(--dur-fast) var(--ease-out),
			transform var(--dur-fast) var(--ease-out);
	}
	.slots li.lit {
		border-style: solid;
		border-color: var(--ink);
		background: var(--accent);
		color: var(--on-accent);
		transform: translateY(-3px);
	}
	.slots li.fading {
		border-style: solid;
		border-color: var(--line-strong);
		opacity: 0;
		transform: none;
		transition: opacity var(--dur-slow) var(--ease-out);
	}
	.slots li.filled {
		border-style: solid;
		border-color: var(--success);
		background: var(--success-soft);
		color: var(--success);
	}
	.board {
		width: 100%;
		max-width: var(--w-text);
	}
</style>
