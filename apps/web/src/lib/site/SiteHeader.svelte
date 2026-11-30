<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { afterNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import LogoMark from '#lib/brand/LogoMark.svelte';
	import { learnerNextStep } from '#lib/courses/learner.svelte.ts';
	import RankBadge from '#lib/courses/RankBadge.svelte';
	import { courses } from '#lib/courses/store.svelte.ts';
	import LogoWordmark from '#lib/brand/LogoWordmark.svelte';
	import StaggeredMenu from '#lib/bits/StaggeredMenu.svelte';
	import ThemeToggle from '#lib/ui/ThemeToggle.svelte';
	import AccountMenu from './AccountMenu.svelte';
	import { NAV_LINKS } from './links.ts';

	let menu: StaggeredMenu | undefined = $state();
	let bar: HTMLElement;
	// The header follows the part of the page under it. Over a [data-surface="dark"] part it is frosted near-black;
	// over a [data-surface="light"] part, plain white. Elsewhere it is frosted at the page top and solid once scrolled.
	let surface = $state<'dark' | 'light' | null>(page.url.pathname === '/' ? 'dark' : null);
	let scrolled = $state(false);
	const solid = $derived(surface === 'light' || (surface === null && scrolled));
	function measure() {
		const middle = bar.offsetHeight / 2;
		const under = [...document.querySelectorAll<HTMLElement>('[data-surface]')].find((el) => {
			const r = el.getBoundingClientRect();
			return r.top <= middle && r.bottom > middle;
		});
		surface = (under?.dataset.surface as 'dark' | 'light' | undefined) ?? null;
		scrolled = window.scrollY > 0;
	}
	onMount(() => {
		let frame = 0;
		const onScroll = () => {
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(measure);
		};
		measure();
		window.addEventListener('scroll', onScroll, { passive: true });
		window.addEventListener('resize', onScroll, { passive: true });
		return () => {
			cancelAnimationFrame(frame);
			window.removeEventListener('scroll', onScroll);
			window.removeEventListener('resize', onScroll);
		};
	});
	afterNavigate(() => {
		menu?.close();
		tick().then(measure);
	});

	const HELP_LINKS = [
		{ label: 'How it works', link: '/how-it-works' },
		{ label: 'FAQ', link: '/faq' },
		{ label: 'Legal', link: '/legal' }
	];

	const user = $derived(page.data.user as App.PageData['user'] | undefined);
	// Signed-in learners on the course see their next lesson from every page.
	const resume = $derived.by(() => {
		if (!user || !courses.loaded || page.url.pathname.startsWith('/learn/')) return null;
		const next = learnerNextStep();
		return next.stage === 'course' && next.lesson ? next : null;
	});
	/** Which of the three areas a page belongs to, so its link is marked as current. Addresses start with their area. */
	const area = $derived.by(() => {
		const path = page.url.pathname;
		const within = (prefix: string) => path === prefix || path.startsWith(`${prefix}/`);
		if (within('/competitive')) return '/competitive';
		if (within('/learn') || path === '/start') return '/learn';
		if (within('/practice')) return '/practice';
		return null;
	});
	const isCurrent = (href: string) => area === href;
	const currentArea = $derived(NAV_LINKS.find((l) => isCurrent(l.href))?.area);
	const menuItems = $derived(
		NAV_LINKS.map((l) => ({ label: l.label, ariaLabel: `${l.label}: ${l.description}`, link: l.href, current: isCurrent(l.href) }))
	);
</script>

<header class={['site-header', surface && `theme-${surface}`]} data-solid={solid || undefined}>
	<div class="bar" bind:this={bar}>
		<a href="/" class="brand" aria-label="squirble home">
			<LogoWordmark class="wordmark" />
			<LogoMark class="mark" />
		</a>

		<nav class="desktop" aria-label="Main">
			{#each NAV_LINKS as link (link.href)}
				<a href={link.href} data-area={link.area} aria-current={isCurrent(link.href) ? 'page' : undefined}>{link.label}</a>
			{/each}
		</nav>

		<div class="actions">
			{#if resume}
				<a class="resume" href={resume.href} title={resume.title}>
					<RankBadge rank={courses.rank.rank} size={22} />
					<span>Continue <b>Lesson {resume.lesson!.order}</b></span>
				</a>
			{/if}
			<ThemeToggle />
			{#if user}
				<AccountMenu {user} />
			{:else}
				<a class="cta" href="/signup">Create account</a>
				<a class="signin" href="/signin">Sign in</a>
			{/if}
			<span class="menu-slot" aria-hidden="true"></span>
		</div>
	</div>
</header>

<!-- Outside the header: its view-transition-name would trap a fixed descendant. -->
<StaggeredMenu
	bind:this={menu}
	class="site-menu {surface ? `theme-${surface}` : ''}"
	isFixed
	items={menuItems}
	socialItems={HELP_LINKS}
	socialsTitle="Help"
	colors={['var(--violet)', 'var(--cyan)']}
	accentColor={currentArea ? `var(--area-${currentArea})` : 'var(--ink)'}
>
	{#snippet footer()}
		{#if !user}
			<div class="menu-account">
				<a class="btn" href="/signin">Sign in</a>
				<a class="btn btn-primary" href="/signup">Create account</a>
			</div>
		{/if}
	{/snippet}
</StaggeredMenu>

<style>
	/* Full-width bar across the top of the screen. Takes no room in the flow (negative margin), so pages start under it. */
	.site-header {
		--bar-pad: clamp(16px, 3vw, 32px);
		position: sticky;
		top: 0;
		z-index: var(--z-header);
		height: var(--header-h);
		margin-bottom: calc(-1 * var(--header-h));
	}
	.bar {
		display: flex;
		align-items: center;
		gap: var(--space-16);
		height: 100%;
		padding: 0 var(--bar-pad);
		background: var(--header-glass);
		box-shadow: var(--header-shade);
		-webkit-backdrop-filter: blur(16px) saturate(1.4);
		backdrop-filter: blur(16px) saturate(1.4);
		view-transition-name: site-header;
		transition:
			background-color var(--dur-fast) var(--ease-out),
			box-shadow var(--dur-fast) var(--ease-out);
	}
	/* Over a dark surface: frosted, close to black. */
	.site-header:global(.theme-dark):not([data-solid]) .bar {
		background: var(--hero-glass);
	}
	/* Over a light surface, or a scrolled page without surfaces: plain solid, nothing else. */
	[data-solid] .bar {
		background: var(--header-solid);
		box-shadow: none;
		-webkit-backdrop-filter: none;
		backdrop-filter: none;
	}
	.brand {
		display: inline-flex;
		color: var(--ink);
		margin-right: var(--space-16);
	}
	/* Sized to the nav links' visual weight. */
	.brand :global(.wordmark) {
		height: 26px;
	}
	.brand :global(.mark) {
		display: none;
		height: 22px;
	}
	.desktop {
		display: flex;
		gap: var(--space-2);
	}
	nav a {
		padding: var(--space-8) var(--space-16);
		border-radius: var(--radius-pill);
		font-size: var(--fs-16);
		font-weight: var(--fw-regular);
		color: var(--ink);
		text-decoration: none;
		white-space: nowrap;
		transition:
			color var(--dur-fast) var(--ease-out),
			background-color var(--dur-fast) var(--ease-out);
	}
	nav a:hover {
		background: var(--surface-2);
	}
	/* Current link in its area's color (data-area sets --accent and --on-accent). */
	nav a[aria-current='page'] {
		color: var(--on-accent);
		background: var(--accent);
	}

	.actions {
		display: flex;
		align-items: center;
		gap: var(--space-8);
		margin-left: auto;
	}
	.resume {
		display: inline-flex;
		align-items: center;
		gap: var(--space-8);
		height: 38px;
		padding: 0 var(--space-12) 0 var(--space-8);
		border-radius: var(--radius-pill);
		border: 1px solid var(--line-strong);
		background: var(--surface);
		font-size: var(--fs-14);
		color: var(--ink-2);
		text-decoration: none;
		white-space: nowrap;
		transition: border-color var(--dur-fast) var(--ease-out);
	}
	.resume b {
		color: var(--ink);
	}
	.resume:hover {
		border-color: var(--ink);
	}
	.signin {
		padding: var(--space-8) var(--space-12);
		font-size: var(--fs-16);
		font-weight: var(--fw-regular);
		color: var(--ink);
		text-decoration: none;
		white-space: nowrap;
	}
	/* The bar's one button: solid ink with the page color for text (white on the dark hero), square-ish corners. */
	.cta {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		height: 40px;
		padding: 0 var(--space-20);
		border-radius: var(--radius);
		background: var(--ink);
		color: var(--bg);
		font-size: var(--fs-16);
		font-weight: var(--fw-semibold);
		text-decoration: none;
		white-space: nowrap;
		transition: filter var(--dur-fast) var(--ease-out);
	}
	.cta:hover {
		filter: brightness(0.88);
	}
	/* Room in the bar for the menu toggle, which lives in the fixed menu layer. */
	.menu-slot {
		display: none;
		width: 72px;
		height: 40px;
	}
	.menu-account {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--space-8);
	}
	/* Toggle lines up with .menu-slot: same top offset, bar height and inner padding. */
	:global(.site-menu) {
		--sm-header-top: 0;
		--sm-header-height: var(--header-h);
		--sm-header-padding: 0 clamp(16px, 3vw, 32px);
		--sm-panel-top: calc(var(--header-h) + 12px);
	}
	@media (max-width: 1100px) {
		.resume span {
			display: none;
		}
		.resume {
			padding: 0 var(--space-8);
		}
	}
	@media (max-width: 900px) {
		.desktop,
		.actions > .signin,
		.actions > .cta {
			display: none;
		}
		.menu-slot {
			display: block;
		}
	}
	@media (min-width: 901px) {
		:global(.site-menu) {
			display: none;
		}
	}
	@media (max-width: 560px) {
		.brand :global(.wordmark) {
			display: none;
		}
		.brand :global(.mark) {
			display: block;
		}
	}
</style>
