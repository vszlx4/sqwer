<script lang="ts">
	import type { Snippet } from 'svelte';
	import RankBadge from '#lib/courses/RankBadge.svelte';
	import type { Rank } from '#lib/courses/progression.ts';
	import { bannerOf } from '#lib/profile.ts';
	import Avatar from './Avatar.svelte';

	/** Public profile card. Shared by the editor preview, account overview and public profile. */
	interface Props {
		name: string;
		username: string;
		headline?: string;
		pronouns?: string;
		bio?: string;
		avatarColor: string;
		avatar?: string | null;
		banner: string;
		rank?: Rank | null;
		stats?: { label: string; value: string; tone?: 'reward' | 'streak' | 'success' | 'info' | 'rank' }[];
		/** Headline level for the name; the public page uses 1. */
		level?: 1 | 2 | 3;
		size?: 'compact' | 'full';
		children?: Snippet;
	}

	let { name, username, headline = '', pronouns = '', bio = '', avatarColor, avatar = null, banner, rank = null, stats = [], level = 2, size = 'full', children }: Props = $props();
	const b = $derived(bannerOf(banner));
</script>

<article class="profile-card" class:compact={size === 'compact'}>
	<div class="banner" style:background={b.css} aria-hidden="true">
		<span class="grain"></span>
	</div>
	<div class="body">
		<div class="identity">
			<span class="avatar-ring"><Avatar {name} color={avatarColor} size={size === 'compact' ? 64 : 92} src={avatar} /></span>
			{#if rank}
				<span class="rank" title={`Rank: ${rank.name}`}><RankBadge {rank} size={size === 'compact' ? 34 : 42} /><span>{rank.name}</span></span>
			{/if}
		</div>
		<svelte:element this={`h${level}`} class="name">{name}</svelte:element>
		<p class="handle">@{username}{#if pronouns}<span class="pronouns">{pronouns}</span>{/if}</p>
		{#if headline}<p class="headline">{headline}</p>{/if}
		{#if bio}<p class="bio">{bio}</p>{/if}
		{#if stats.length}
			<dl class="stats">
				{#each stats as s (s.label)}
					<div><dt>{s.label}</dt><dd class={s.tone ?? ''}>{s.value}</dd></div>
				{/each}
			</dl>
		{/if}
		{@render children?.()}
	</div>
</article>

<style>
	.profile-card {
		overflow: hidden;
		border-radius: var(--radius);
		border: 1px solid var(--line-strong);
		background: var(--surface);
		box-shadow: var(--shadow);
	}
	.banner {
		position: relative;
		height: 120px;
	}
	.compact .banner {
		height: 76px;
	}
	/* A faint key grid over every banner, so even plain colours feel made for squirble. */
	.grain {
		position: absolute;
		inset: 0;
		background:
			linear-gradient(color-mix(in srgb, var(--white) 14%, transparent) 1px, transparent 1px) 0 0 / 28px 28px,
			linear-gradient(90deg, color-mix(in srgb, var(--white) 14%, transparent) 1px, transparent 1px) 0 0 / 28px 28px;
		mask-image: linear-gradient(to bottom, #000, transparent);
	}
	.body {
		display: flex;
		flex-direction: column;
		gap: var(--space-6);
		padding: 0 var(--space-24) var(--space-24);
	}
	.compact .body {
		padding: 0 var(--space-16) var(--space-16);
	}
	.identity {
		position: relative;
		z-index: 1;
		display: flex;
		align-items: flex-end;
		justify-content: space-between;
		gap: var(--space-12);
		margin-top: calc(var(--space-48) * -1);
		margin-bottom: var(--space-6);
	}
	.compact .identity {
		margin-top: calc(var(--space-32) * -1);
	}
	.avatar-ring {
		display: inline-flex;
		padding: var(--space-4);
		border-radius: var(--radius);
		background: var(--surface);
	}
	.rank {
		display: inline-flex;
		align-items: center;
		gap: var(--space-6);
		padding: var(--space-4) var(--space-10) var(--space-4) var(--space-4);
		border-radius: var(--radius);
		background: var(--rank-soft);
		color: var(--rank);
		font-size: var(--fs-13);
		font-weight: var(--fw-bold);
	}
	.name {
		font-family: var(--font-serif);
		font-weight: var(--fw-regular);
		font-size: var(--fs-32);
		line-height: var(--lh-snug);
		color: var(--ink);
		overflow-wrap: anywhere;
	}
	.compact .name {
		font-size: var(--fs-24);
	}
	.handle {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-8);
		font-size: var(--fs-14);
		color: var(--ink-2);
	}
	.pronouns {
		padding: 1px var(--space-8);
		border-radius: var(--radius);
		background: var(--surface-2);
		font-size: var(--fs-13);
	}
	.headline {
		margin-top: var(--space-4);
		font-size: var(--fs-16);
		font-weight: var(--fw-semibold);
		color: var(--ink);
	}
	.bio {
		font-size: var(--fs-15);
		line-height: var(--lh-body);
		color: var(--ink-2);
		white-space: pre-line;
		overflow-wrap: anywhere;
	}
	.stats {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(90px, 1fr));
		gap: var(--space-8);
		margin-top: var(--space-10);
	}
	.stats div {
		padding: var(--space-10) var(--space-12);
		border-radius: var(--radius);
		background: var(--bg);
		border: 1px solid var(--line);
	}
	.stats dt {
		font-size: var(--fs-12);
		color: var(--ink-2);
	}
	.stats dd {
		font-size: var(--fs-20);
		font-weight: var(--fw-bold);
		font-variant-numeric: tabular-nums;
		color: var(--ink);
	}
	.stats dd.reward {
		color: var(--reward);
	}
	.stats dd.streak {
		color: var(--streak);
	}
	.stats dd.success {
		color: var(--success);
	}
	.stats dd.info {
		color: var(--info);
	}
	.stats dd.rank {
		color: var(--rank);
	}
</style>
