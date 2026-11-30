<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import type { Component } from 'svelte';
	import { CHAPTERS, LESSONS, PARTS } from '#lib/courses/catalog.ts';
	import { learnerNextStep } from '#lib/courses/learner.svelte.ts';
	import { courses } from '#lib/courses/store.svelte.ts';
	import CardSwap from '#lib/bits/CardSwap.svelte';
	import GradualBlur from '#lib/bits/GradualBlur.svelte';
	import EchoPreview from '#lib/landing/games/EchoPreview.svelte';
	import FallingLetters from '#lib/landing/games/FallingLetters.svelte';
	import FallingWords from '#lib/landing/games/FallingWords.svelte';
	import KeyHuntPreview from '#lib/landing/games/KeyHuntPreview.svelte';
	import ListenPreview from '#lib/landing/games/ListenPreview.svelte';
	import RacePreview from '#lib/landing/games/RacePreview.svelte';
	import MapPreview from '#lib/landing/MapPreview.svelte';
	import PixelField from '#lib/landing/PixelField.svelte';
	import { partKeys, partLessons, ROWS } from '#lib/landing/partKeys.ts';
	import RankTimeline from '#lib/landing/RankTimeline.svelte';
	import { parallax, reveal, stagger } from '#lib/motion/actions.ts';
	import { motion, whenMotion } from '#lib/motion/gsap.ts';
	import { DURATIONS, STAGGER } from '#lib/motion/tokens.ts';
	import { LESSON_MINUTES, roughTime } from '#lib/courses/journey.ts';
	import { results } from '#lib/results/store.svelte.ts';
	import Seo from '#lib/site/Seo.svelte';
	import { CONTACT_EMAIL } from '#lib/site/links.ts';
	import Icon from '#lib/ui/Icon.svelte';
	import Marquee from '#lib/ui/Marquee.svelte';

	let ready = $state(false);
	let heroCopy: HTMLElement;
	// The course part at the front of the deck, and the time until the next one comes forward (0 to 1).
	let part = $state(0);
	let wait = $state(0);
	onMount(() => {
		results.load();
		ready = true;
		// three.js loads in its own chunk after the page is up.
		import('#lib/bits/Dither.svelte').then((m) => (Dither = m.default));
		const mm = whenMotion(() => {
			enterHero(heroCopy);
		});
		return () => mm.revert();
	});

	// Hero copy rises in on load. CSS holds it hidden until then; skip if its fallback already showed it.
	function enterHero(copy: HTMLElement): void {
		const parts = copy.children;
		const shown = getComputedStyle(parts[0]).opacity === '1';
		copy.dataset.entered = '';
		if (shown) return;
		motion().fromTo(
			parts,
			{ opacity: 0, y: 14 },
			{ opacity: 1, y: 0, duration: DURATIONS.reveal, ease: 'out-soft', stagger: STAGGER.base, clearProps: 'transform' }
		);
	}
	let Dither = $state<Component<{ waveColors?: [number, number, number][]; colorNum?: number; pixelSize?: number; waveSpeed?: number; waveAmplitude?: number; enableMouseInteraction?: boolean; disableAnimation?: boolean; clouds?: boolean; falloff?: number }>>();

	// Returning learners are offered their next step instead of starting again.
	const next = $derived(ready && courses.loaded ? learnerNextStep() : null);
	const returning = $derived(next !== null && next.stage !== 'welcome');
	const cta = $derived(returning && next ? { href: next.href, label: next.action } : { href: '/start', label: 'Get started' });

	const GAMES = [
		{ kind: 'falling', Preview: FallingLetters, title: 'Falling letters', body: 'Letters drop from the top. Type each one before it lands.' },
		{ kind: 'words', Preview: FallingWords, title: 'Falling words', body: 'Whole words fall instead of letters. Type each before it lands; they speed up as you go.' },
		{ kind: 'listen', Preview: ListenPreview, title: 'Listen and type', body: 'Hear a word and type it, without seeing it first.' },
		{ kind: 'keyhunt', Preview: KeyHuntPreview, title: 'Key hunt', body: 'A key lights up. Find it by touch before its light runs out.' },
		{ kind: 'race', Preview: RacePreview, title: 'Race', body: 'Type a passage before the pacer reaches the finish line.' },
		{ kind: 'echo', Preview: EchoPreview, title: 'Echo', body: 'The letters of a word light up one at a time and fade. Type the word from memory.' }
	] as const;

	// The hero field in grays only: dark to light steps, blended by the dither.
	const GRAYS: [number, number, number][] = [
		[0.22, 0.22, 0.22],
		[0.24, 0.24, 0.24],
		[0.26, 0.26, 0.26]
	];

	// The release notes for the version this copy runs.
	const RELEASE_URL = `https://github.com/vszlx4/sqwer/releases/tag/v${__APP_VERSION__}`;
	// The banner under the hero: short lines of encouragement, drifting on their own.
	const DRIFT = ['Your hands already know the way', 'Accuracy first, speed follows', 'A few minutes, every day', 'Eyes on the words, not the keys'];

	// What a learner types by the end of each part: the typed run, then what is still ahead of the caret.
	const SAMPLES: Record<(typeof PARTS)[number]['id'], [string, string]> = {
		letters: ['a glad lass asks', ' for jars of salsa'],
		marks: ['Dear Sam, the train', ' leaves at 9:45. Ready?'],
		words: ['the river runs past', ' the old mill at dawn'],
		mastery: ['if (x > 0) { ret', 'urn [x, y]; } // 92 wpm']
	};
	const KEYS = PARTS.map((_, i) => partKeys(i));
	const KEY_LABEL: Record<string, string> = { 'shift-l': 'shift', 'shift-r': 'shift' };

	// One mark per course part in the window bars: circle, square, triangle, diamond.
	const SHAPES = [
		'<circle cx="6" cy="6" r="5.5"/>',
		'<rect x="1" y="1" width="10" height="10" rx="1.5"/>',
		'<path d="M6 .5 11.5 11h-11z"/>',
		'<path d="M6 0 12 6 6 12 0 6z"/>'
	];

	const site = $derived(page.data.siteUrl ?? '');
	const jsonLd = $derived([
		{ '@context': 'https://schema.org', '@type': 'Organization', name: 'squirble', url: site, logo: `${site}/favicon.svg`, email: CONTACT_EMAIL },
		{ '@context': 'https://schema.org', '@type': 'WebSite', name: 'squirble', url: site },
		{
			'@context': 'https://schema.org',
			'@type': 'Course',
			name: 'The squirble typing course',
			description: `A free touch-typing course of ${LESSONS.length} lessons in ${CHAPTERS.length} chapters, from the home row to fluent typing.`,
			provider: { '@type': 'Organization', name: 'squirble', url: site },
			isAccessibleForFree: true
		}
	]);
</script>

<Seo
	description={`Learn to type properly, one key at a time: a free course of ${LESSONS.length} short lessons with games, from your first two keys to fluent typing.`}
	{jsonLd}
/>

<div class="landing">
	<!-- Hero: always dark, whatever the theme, filling the first screen. The slogan over a grayscale dither field, laid
	     on three columns, with two stepped tiles at the bottom; the banner of short lines waits below the fold. -->
	<section class="hero theme-dark" aria-labelledby="hero-title" data-surface="dark">
		<div class="hero-stage band">
			<div class="hero-field">
				{#if Dither}
					<Dither waveColors={GRAYS} colorNum={6} pixelSize={2} waveSpeed={0.12} waveAmplitude={0.3} clouds={false} falloff={0.4} enableMouseInteraction={false} />
				{/if}
			</div>
			<div class="hero-columns" aria-hidden="true"><span></span><span></span><span></span></div>
			<div class="hero-copy" bind:this={heroCopy}>
				<h1 id="hero-title"><span>Speed with confidence,</span> <span>without looking down</span></h1>
				<p class="lede">Learn touch typing step by step from your very first key to fluent speed</p>
				<a class="btn-gradient hero-cta" href={cta.href}>
					<span class="cta-text">
						{#if returning && next}<small>{next.title}</small>{/if}
						<span>{cta.label}</span>
					</span>
					<Icon name="arrow" size={18} />
				</a>
			</div>
			<div class="hero-tiles">
				<a class="tile tile-guide" href="/how-it-works">
					<span class="tile-label">Guide</span>
					<span class="tile-title">How squirble teaches touch typing</span>
				</a>
				<a class="tile tile-release" href={RELEASE_URL} rel="noopener">
					<span class="tile-label version" translate="no">v{__APP_VERSION__}</span>
					<span class="tile-title">What's new in squirble</span>
				</a>
			</div>
		</div>
		<Marquee class="hero-banner" items={DRIFT} />
	</section>

	<!-- Lessons and games: always light, on one field of big pixels. -->
	<div class="pixel-zone theme-light" data-surface="light">
		<PixelField class="zone-field" />

		<!-- The course road: one window per course part; idle windows take turns at the front. -->
		<section id="road" class="road band on-band" data-area="learn" aria-labelledby="road-title">
			<div class="road-stage">
				<header class="section-head" use:stagger>
					<h2 id="road-title">One long road, {CHAPTERS.length} chapters, {LESSONS.length} lessons</h2>
					<p class="road-lede">
						Four parts, each built on the one before. Start at the beginning, or let a one-minute test find your chapter.
					</p>
					<div class="road-progress">
						<span class="count" aria-hidden="true">{String(part + 1).padStart(2, '0')} / {String(PARTS.length).padStart(2, '0')}</span>
						<span class="ticks" aria-hidden="true">
							{#each PARTS as q, i (q.id)}
								<span class:done={i < part} class:on={i === part} style:--part="var(--{q.colour})" style:--fill={i === part ? wait : 0}></span>
							{/each}
						</span>
					</div>
					<p class="road-end"><a class="link-arrow" href="/learn">Open the full roadmap <Icon name="arrow" size={16} /></a></p>
				</header>
				<div class="road-deck" use:reveal={{ y: 40 }}>
					<div class="deck-anchor">
						<CardSwap
							items={[...PARTS]}
							bind:current={part}
							bind:wait
							width="var(--card-w)"
							height="var(--card-h)"
							spreadX={0.06}
							spreadY={0.11}
							rotateX={6}
							rotateY={10}
							perspective={2400}
							interval={6}
							label="Course parts"
						>
							{#snippet card(q, i)}
								<div class="window" style:--part="var(--{q.colour})" style:--part-ink="var(--{q.colour}-ink)">
									<div class="window-bar">
										<span class="shapes" aria-hidden="true">
											{#each PARTS as _, j (j)}
												<svg class="shape" class:lit={j <= i} viewBox="0 0 12 12">{@html SHAPES[j]}</svg>
											{/each}
										</span>
										<h3>{q.title}</h3>
									</div>
									<div class="window-body">
										<div class="w-head">
											<span class="w-num" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
											<p class="window-summary">{q.summary}</p>
										</div>
										<p class="w-type" aria-hidden="true"><span class="typed">{SAMPLES[q.id][0]}</span><span class="caret"></span><span class="ahead">{SAMPLES[q.id][1]}</span></p>
										<div class="w-board" aria-hidden="true">
											{#each ROWS as row, r (r)}
												<div class="w-row" style:--indent={r}>
													{#each row as k (k)}
														<span class="w-key {KEYS[i]!.get(k)}" class:wide={k.startsWith('shift')}>{KEY_LABEL[k] ?? k}</span>
													{/each}
												</div>
											{/each}
										</div>
										<dl class="w-stats">
											<div><dt>Chapters</dt><dd>{q.chapters.length}</dd></div>
											<div><dt>Lessons</dt><dd>{partLessons(q)}</dd></div>
											<div><dt>Course time</dt><dd>{roughTime(partLessons(q) * LESSON_MINUTES)}</dd></div>
										</dl>
									</div>
								</div>
							{/snippet}
						</CardSwap>
					</div>
					<GradualBlur position="bottom" height="var(--drop)" strength={2.4} divCount={4} curve="bezier" zIndex={20} />
				</div>
			</div>
		</section>

		<!-- Games: a band with live previews. -->
		<section class="games band on-band" data-area="games" aria-labelledby="games-title">
			<header class="section-head" use:reveal>
				<h2 id="games-title">Practice that feels like a game</h2>
				<p>Every lesson mixes short drills with games, so repetition never feels like repetition.</p>
			</header>
			<div class="game-grid">
				{#each GAMES as g, i (g.kind)}
					<!-- Stagger per row of three; each card triggers on its own, so phones never wait. -->
					<article class="game" use:reveal={{ delay: (i % 3) * STAGGER.base }}>
						<div class="preview" aria-hidden="true"><g.Preview /></div>
						<h3>{g.title}</h3>
						<p>{g.body}</p>
					</article>
				{/each}
			</div>
		</section>

	</div>

	<!-- Levels and the keyboard: always dark, on the hero's charcoal. -->
	<div class="dark-zone theme-dark" data-surface="dark">
		<!-- Ranks: motivation without competition. -->
		<section class="ranks band" data-area="competitive" aria-labelledby="ranks-title">
			<header class="section-head center" use:reveal>
				<h2 id="ranks-title">Watch yourself grow</h2>
				<p>Earn stars in every lesson and climb ten ranks, from Novice to Legend. Your progress is measured against yourself, never against others.</p>
			</header>
			<RankTimeline />
		</section>

		<!-- For typists who already type. -->
		<section class="split band technique" data-area="map" aria-labelledby="map-title">
			<div class="copy" use:reveal>
				<h2 id="map-title">See how your hands really type</h2>
				<p>
					Self-taught typists often use their own fingering. The finger map records which finger you use for every key, and
					the finger speed assessment measures each finger, so you know exactly what to retrain.
				</p>
				<ul class="checks">
					<li><Icon name="check" size={18} /> Keys you type with a non-standard finger</li>
					<li><Icon name="check" size={18} /> Habits that depend on the neighboring key</li>
					<li><Icon name="check" size={18} /> The speed and accuracy of each finger</li>
				</ul>
			</div>
			<div class="visual" use:parallax={{ distance: -40 }}>
				<div class="card" use:reveal={{ delay: STAGGER.base }}>
					<MapPreview />
				</div>
			</div>
		</section>
	</div>
</div>

<style>
	.landing {
		display: flex;
		flex-direction: column;
		/* The last band runs down to the footer: no strip of page and no second border between them. */
		margin-bottom: calc(-1 * var(--main-bottom));
	}
	h2 {
		margin-top: var(--space-10);
		font-size: var(--fs-display);
		line-height: var(--lh-snug);
		letter-spacing: var(--tr-tight);
	}
	.section-head {
		max-width: var(--w-text);
	}
	.section-head.center {
		margin: 0 auto;
		text-align: center;
	}
	.section-head > p:last-child {
		margin-top: var(--space-16);
		font-size: var(--fs-18);
		line-height: var(--lh-body);
		color: var(--ink-2);
	}

	/* ---------- Hero ---------- */
	/* Always dark (.theme-dark): its own background and ink, whatever the theme. */
	.hero {
		/* The hero palette (app.css) over the dark tokens. */
		--bg: var(--hero-bg);
		--line: var(--hero-line);
		--ink: var(--hero-ink);
		--ink-2: var(--hero-ink-2);
		color: var(--ink);
		/* Starts at the page top, under the header and over main's top padding. */
		margin-top: calc(-1 * (var(--header-h) + var(--main-top)));
	}
	/* The whole first screen: the copy at the top, the tiles on the bottom edge. svh keeps it steady while mobile
	   toolbars move. The columns take 72% of the window, centered, whatever the page width. */
	.hero-stage {
		margin-inline: calc(50% - 36vw);
		display: grid;
		align-content: start;
		min-height: 100vh;
		min-height: 100svh;
		padding-top: calc(var(--header-h) + clamp(var(--space-48), 14vh, 160px)); /* off-scale: follows the window */
	}
	/* Full-bleed dither field on the hero's own background. */
	.hero-field {
		position: absolute;
		inset: 0 calc(50% - 50vw);
		z-index: -2;
		overflow: hidden;
		background: var(--bg);
	}
	/* The dots fade in; the background under them is there from the first frame. */
	.hero-field > :global(*) {
		animation: field-in 1200ms ease-out both;
	}
	@keyframes field-in {
		from {
			opacity: 0;
		}
	}
	/* Three equal columns across the page, each edge a hairline from the top of the screen to the bottom. */
	.hero-columns {
		position: absolute;
		inset: 0;
		z-index: -1;
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		pointer-events: none;
	}
	.hero-columns span {
		border-left: 1.5px solid var(--line);
	}
	.hero-columns span:last-child {
		border-right: 1.5px solid var(--line);
	}
	/* The slogan runs across all three columns; the rest sits in the first. Text starts on the first line and keeps
	   an inset from the next; only the button fills its column. The container sizes the slogan (--fs-slogan). */
	.hero-copy {
		--inset: var(--space-32);
		container-type: inline-size;
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		align-content: start;
	}
	.hero-copy > * {
		grid-column: 1;
	}
	.hero-copy > h1 {
		grid-column: 1 / -1;
		padding-right: var(--inset);
		font-family: var(--font-sans);
		font-size: var(--fs-slogan);
		font-weight: var(--fw-bold);
		line-height: var(--lh-tight);
		letter-spacing: var(--tr-display);
		text-wrap: wrap;
	}
	h1 span {
		display: block;
	}
	/* Sizes below follow the reference's proportions of the window. */
	.lede {
		margin-top: clamp(var(--space-32), 7vh, var(--space-96));
		padding-right: var(--inset);
		font-size: clamp(16px, 1.9vw, 30px); /* off-scale: follows the window */
		font-weight: var(--fw-light);
		line-height: var(--lh-base);
		color: var(--ink-2);
	}
	.hero-cta {
		min-height: clamp(48px, 4.6vw, 76px); /* off-scale: follows the window */
		margin-top: clamp(var(--space-32), 6vh, var(--space-64));
		padding-inline: clamp(16px, 1.6vw, 32px); /* off-scale: follows the window */
		font-size: clamp(15px, 1.25vw, 20px); /* off-scale: follows the window */
	}
	/* A returning learner's progress line rides in the button, above the action. */
	.cta-text {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
	}
	.cta-text small {
		font-size: var(--fs-13);
		font-weight: var(--fw-regular);
		opacity: 0.8;
	}
	/* Two tiles stepped down the last two columns, resting near the bottom edge beside the copy: the release in the
	   third, the guide below it in the second. */
	.hero-tiles {
		position: absolute;
		inset-inline: 0;
		bottom: clamp(var(--space-32), 7vh, var(--space-96));
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		/* The grid spans the empty first column over the button; only the tiles take the pointer. */
		pointer-events: none;
	}
	.tile {
		pointer-events: auto;
		display: flex;
		flex-direction: column;
		justify-content: space-between;
		gap: var(--space-24);
		min-height: clamp(96px, 12.5vh, 170px); /* off-scale: follows the window */
		padding: clamp(16px, 1.6vw, 32px); /* off-scale: follows the window */
		background: linear-gradient(135deg, var(--hero-tile), var(--hero-tile-2));
		color: var(--ink);
		text-decoration: none;
		transition: filter var(--dur-fast) var(--ease-out);
	}
	.tile:hover {
		filter: brightness(1.12);
	}
	.tile:focus-visible {
		outline: 2px solid var(--ink);
		outline-offset: -2px;
	}
	.tile-release {
		grid-area: 1 / 3;
	}
	.tile-guide {
		grid-area: 2 / 2;
	}
	.tile-label {
		font-family: var(--font-mono);
		font-size: var(--fs-12);
		letter-spacing: var(--tr-wide);
		text-transform: uppercase;
		color: var(--hero-tile-ink);
	}
	.tile-label.version {
		text-transform: none;
		color: var(--hero-tile-accent);
	}
	.tile-title {
		font-size: clamp(16px, 1.25vw, 22px); /* off-scale: follows the window */
		font-weight: var(--fw-semibold);
		line-height: var(--lh-base);
	}
	/* The banner: a darker full-width strip right under the first screen. */
	.hero :global(.hero-banner) {
		position: relative;
		margin-inline: calc(50% - 50vw);
		padding-block: var(--space-32);
		background: var(--hero-strip);
		font-size: var(--fs-20);
		font-weight: var(--fw-semibold);
		color: var(--hero-ink-3);
	}
	/* Held until enterHero runs; shown anyway after 2s if scripts never do. */
	@media (prefers-reduced-motion: no-preference) {
		.hero-copy:not([data-entered]) > * {
			opacity: 0;
			animation: hero-fallback 0s 2s forwards;
		}
	}
	@keyframes hero-fallback {
		to {
			opacity: 1;
		}
	}

	/* ---------- Lessons and games: light in either theme, on one field of big pixels ---------- */
	.pixel-zone {
		position: relative;
		isolation: isolate;
		color: var(--ink);
	}
	.pixel-zone :global(.zone-field) {
		position: absolute;
		inset: 0 calc(50% - 50vw);
		z-index: -1;
	}
	/* The sections sit straight on the field. */
	.pixel-zone .band::before {
		background: none;
	}

	/* ---------- Levels and the keyboard: dark in either theme, on the hero's charcoal ---------- */
	.dark-zone {
		--bg: var(--hero-bg);
		--line: var(--hero-line);
		--ink: var(--hero-ink);
		--ink-2: var(--hero-ink-2);
		position: relative;
		isolation: isolate;
		color: var(--ink);
	}
	.dark-zone::before {
		content: '';
		position: absolute;
		inset: 0 calc(50% - 50vw);
		z-index: -1;
		background: var(--bg);
	}
	/* One continuous charcoal from Levels into the keyboard: no band, no line between them. */
	.dark-zone .technique {
		--band: transparent;
	}
	.dark-zone .technique::before {
		border-top: none;
	}

	/* ---------- The road ---------- */
	/* A band. Its top padding fades in from the page, so the hero runs into it without a seam. */
	.road {
		padding-top: clamp(var(--space-64), 9vw, var(--space-96));
		color: var(--band-ink);
	}
	.road::before {
		background: linear-gradient(
			to bottom,
			transparent,
			color-mix(in srgb, var(--band-bg) 20%, transparent) 6svh,
			color-mix(in srgb, var(--band-bg) 65%, transparent) 15svh,
			var(--band-bg) 28svh
		);
	}
	.road .link-arrow {
		color: var(--band-ink);
	}
	.road-stage {
		display: grid;
		grid-template-columns: minmax(0, 0.85fr) minmax(0, 1.15fr);
		align-items: center;
		gap: var(--space-48);
		margin-right: calc(50% - 50vw);
	}
	.road-stage .section-head {
		margin: 0;
		text-align: left;
	}
	.road-lede {
		margin-top: var(--space-16);
		font-size: var(--fs-18);
		line-height: var(--lh-body);
		color: var(--band-ink-2);
	}
	.road-progress {
		display: flex;
		align-items: center;
		gap: var(--space-16);
		margin-top: var(--space-32);
	}
	.count {
		font-variant-numeric: tabular-nums;
		font-size: var(--fs-14);
		color: var(--band-ink-2);
	}
	.ticks {
		display: flex;
		gap: var(--space-6);
	}
	/* One bar per part: parts behind are filled, the one in front fills up until the next card comes forward. */
	.ticks span {
		position: relative;
		width: 40px;
		height: 4px;
		overflow: hidden;
		border-radius: var(--radius);
		background: color-mix(in srgb, var(--band-ink) 15%, transparent);
	}
	.ticks span::after {
		content: '';
		position: absolute;
		inset: 0;
		background: var(--part);
		transform: scaleX(var(--fill));
		transform-origin: left;
	}
	.ticks span.done::after {
		transform: none;
		opacity: 0.45;
	}
	/* Without the clock (reduced motion, no scripts) the front part just shows as filled. */
	@media (prefers-reduced-motion: reduce) {
		.ticks span.on::after {
			transform: none;
		}
	}
	.road-end {
		margin-top: var(--space-24);
	}
	/* Deck column runs to the screen edge; windows bleed off its right and bottom. The blur covers the bottom strip. */
	.road-deck {
		--card-w: max(64rem, 58vw);
		--card-h: min(740px, 82svh);
		--drop: 220px;
		position: relative;
		display: flex;
		align-items: flex-end;
		/* The front window plus the strips of the three behind it, less what bleeds off the bottom. */
		height: calc(var(--card-h) * 1.3);
		overflow: clip;
		/* The last strip fades into the band, so the blur's bottom edge never shows the page behind the screen edge. */
		mask-image: linear-gradient(to bottom, #000 calc(100% - var(--drop) * 0.45), transparent);
	}
	.deck-anchor {
		margin-bottom: calc(var(--card-h) * -0.04);
	}
	.road-deck :global(.deck > ol > li) {
		border-color: color-mix(in srgb, var(--band-ink) 16%, transparent);
		background: var(--band-bg);
	}
	/* A window: title bar in the part's colour with the four part marks, body tinted by the part. */
	.window {
		display: flex;
		flex-direction: column;
		height: 100%;
		background: color-mix(in srgb, var(--part) 10%, var(--band-bg-deep));
	}
	.window-bar {
		display: flex;
		align-items: center;
		gap: var(--space-20);
		height: 64px;
		flex: none;
		padding: 0 var(--space-24);
		background: var(--part);
		color: var(--on-hue);
	}
	.shapes {
		display: flex;
		gap: var(--space-8);
	}
	.shape {
		width: 13px;
		height: 13px;
		fill: color-mix(in srgb, var(--on-hue) 28%, transparent);
	}
	.shape.lit {
		fill: var(--white);
		filter: drop-shadow(0 1px 1.5px color-mix(in srgb, var(--on-hue) 45%, transparent));
	}
	.window-bar h3 {
		overflow: hidden;
		font-size: var(--fs-20);
		font-weight: var(--fw-bold);
		white-space: nowrap;
		text-overflow: ellipsis;
	}
	.window-body {
		display: flex;
		flex-direction: column;
		gap: var(--space-24);
		padding: var(--space-32) var(--space-32);
		transition: opacity var(--dur-slow) var(--ease-out);
	}
	.window-summary {
		max-width: 22ch;
		font-family: var(--font-serif);
		font-size: var(--fs-title);
		line-height: var(--lh-snug);
		color: var(--band-ink);
	}
	.w-head {
		display: flex;
		align-items: baseline;
		gap: var(--space-24);
	}
	.w-num {
		font-family: var(--font-mono);
		font-size: var(--fs-display);
		font-weight: var(--fw-light);
		line-height: var(--lh-tight);
		color: var(--part-ink);
	}
	/* A line as the learner types it by the end of the part, the caret where the hands are. */
	.w-type {
		font-family: var(--font-mono);
		font-size: var(--fs-18);
		white-space: nowrap;
		/* The text still ahead: lighter than the typed run, 4.5:1 on the part's tint. */
		color: var(--band-ink-2);
	}
	.w-type .typed {
		color: var(--band-ink);
	}
	.caret {
		display: inline-block;
		width: 0.6em;
		height: 1.15em;
		margin: 0 1px -0.2em;
		background: var(--part);
		animation: caret 1.1s steps(1) infinite;
	}
	@keyframes caret {
		50% {
			opacity: 0;
		}
	}
	/* The part's keys on a small board: new ones in the part color, earlier ones dim, the rest outlined. */
	.w-board {
		display: flex;
		flex-direction: column;
		gap: var(--space-6);
	}
	.w-row {
		display: flex;
		gap: var(--space-6);
		padding-left: calc(var(--indent) * var(--space-16));
	}
	.w-key {
		display: grid;
		place-items: center;
		width: 28px;
		height: 28px;
		border-radius: var(--radius);
		border: 1px solid color-mix(in srgb, var(--band-ink) 14%, transparent);
		font-family: var(--font-mono);
		font-size: var(--fs-12);
		/* Keys still ahead: told apart from known keys by their outline alone, 4.5:1 on the window. */
		color: var(--band-ink-2);
	}
	.w-key.wide {
		width: 48px;
		font-size: var(--fs-10);
	}
	.w-key.known {
		border-color: color-mix(in srgb, var(--part) 30%, transparent);
		background: color-mix(in srgb, var(--part) 12%, transparent);
		color: var(--band-ink-2);
	}
	.w-key.new {
		border-color: var(--part);
		background: var(--part);
		color: var(--on-hue);
		font-weight: var(--fw-semibold);
	}
	.w-stats {
		display: flex;
		gap: var(--space-40);
		padding-top: var(--space-20);
		border-top: 1px solid color-mix(in srgb, var(--part) 25%, transparent);
	}
	.w-stats dt {
		font-size: var(--fs-12);
		letter-spacing: var(--tr-wide);
		text-transform: uppercase;
		color: var(--band-ink-2);
	}
	.w-stats dd {
		margin-top: var(--space-4);
		font-family: var(--font-mono);
		font-size: var(--fs-20);
		color: var(--band-ink);
	}
	/* Behind the front window only the title bars read; their bodies stay empty. */
	.road-deck :global(.deck > ol > li:not([aria-current]) .window-body) {
		opacity: 0;
	}

	/* ---------- Drift ---------- */
	/* Clear air above and below the curve, so the road and the games each get their own room. */

	/* ---------- Games ---------- */
	.games {
		padding: clamp(var(--space-64), 9vw, var(--space-96)) 0;
		color: var(--band-ink);
	}
	.games::before {
		background:
			radial-gradient(circle at 1px 1px, var(--band-dot) 1px, transparent 0) 0 0 / 24px 24px,
			var(--band-bg);
	}
	.games .section-head > p:last-child {
		color: var(--band-ink-2);
	}
	/* One card for all the games: equal cells split by hairlines (the 1px gap shows the card's line color). */
	.game-grid {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 1px;
		margin-top: var(--space-40);
		overflow: hidden;
		border: 1px solid var(--band-line);
		border-radius: var(--radius);
		background: var(--band-line);
	}
	.game {
		display: flex;
		flex-direction: column;
		gap: var(--space-8);
		padding: var(--space-24);
		background: var(--band-surface);
	}
	.game h3 {
		margin-top: var(--space-8);
		font-size: var(--fs-18);
		font-weight: var(--fw-bold);
	}
	.game p {
		font-size: var(--fs-15);
		line-height: var(--lh-body);
		color: var(--band-ink-2);
	}
	.preview {
		position: relative;
		height: 170px;
		overflow: hidden;
		border-radius: var(--radius);
		background:
			radial-gradient(circle at 1px 1px, var(--band-dot) 1px, transparent 0) 0 0 / 16px 16px,
			var(--band-bg);
		border: 1px solid var(--band-line);
	}
	/* ---------- Ranks ---------- */
	.ranks {
		padding: clamp(var(--space-64), 9vw, var(--space-96)) 0;
	}

	/* ---------- Technique ---------- */
	.split {
		display: grid;
		grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr);
		gap: clamp(var(--space-32), 5vw, var(--space-64));
		align-items: center;
	}
	.technique {
		--band: var(--surface);
		padding: clamp(var(--space-64), 9vw, var(--space-96)) 0;
	}
	.technique::before {
		border-top: 1px solid var(--line);
	}
	.copy {
		display: flex;
		flex-direction: column;
		gap: var(--space-16);
	}
	.copy > p {
		font-size: var(--fs-18);
		line-height: var(--lh-body);
		color: var(--ink-2);
	}
	.checks {
		display: flex;
		flex-direction: column;
		gap: var(--space-10);
		margin-top: var(--space-4);
	}
	.checks li {
		display: flex;
		align-items: flex-start;
		gap: var(--space-10);
		font-size: var(--fs-16);
		font-weight: var(--fw-regular);
	}
	.checks :global(svg) {
		flex-shrink: 0;
		margin-top: var(--space-2);
		padding: var(--space-2);
		border-radius: var(--radius);
		background: var(--accent);
		color: var(--on-accent);
	}
	.visual .card {
		background: var(--bg);
		padding: clamp(var(--space-20), 2.4vw, var(--space-32));
	}

	@media (max-width: 1100px) {
		.game-grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
	@media (max-width: 900px) {
		/* One column on narrow screens: the inner edges go, the outer ones stay. */
		.hero-columns {
			grid-template-columns: 1fr;
		}
		.hero-columns span:not(:first-child) {
			display: none;
		}
		.hero-columns span:first-child {
			border-right: 1.5px solid var(--line);
		}
		.hero-copy > * {
			grid-column: 1 / -1;
		}
		.hero-copy {
			--inset: var(--space-20);
		}
		.hero-tiles {
			position: static;
			grid-template-columns: 1fr;
			gap: var(--space-8);
			margin-top: var(--space-48);
		}
		.hero-stage {
			margin-inline: 0;
		}
		.tile-release,
		.tile-guide {
			grid-area: auto;
		}
		.split {
			grid-template-columns: 1fr;
		}
		/* The road stacks: copy over the deck. */
		.road-stage {
			grid-template-columns: minmax(0, 1fr);
			gap: var(--space-32);
		}
		.road-stage .section-head {
			padding-right: var(--space-16);
		}
		.road-lede {
			font-size: var(--fs-15);
		}
		.road-progress {
			margin-top: var(--space-16);
		}
		.road-end {
			margin-top: var(--space-12);
		}
		.road-deck {
			--card-w: 100vw;
			--card-h: min(520px, 62svh);
			--drop: 120px;
		}
		.window-bar {
			height: 50px;
			gap: var(--space-12);
			padding: 0 var(--space-16);
		}
		.window-bar h3 {
			font-size: var(--fs-16);
		}
		.window-body {
			gap: var(--space-20);
			padding: var(--space-24) var(--space-20);
		}
		.window-summary {
			font-size: var(--fs-24);
		}
		.w-key {
			width: 22px;
			height: 22px;
			font-size: var(--fs-10);
		}
		.w-key.wide {
			width: 36px;
		}
		.w-row {
			gap: var(--space-4);
			padding-left: calc(var(--indent) * var(--space-8));
		}
		.w-board {
			gap: var(--space-4);
		}
		.w-stats {
			gap: var(--space-24);
		}
	}
	@media (max-width: 560px) {
		.game-grid {
			grid-template-columns: 1fr;
		}
	}
</style>
