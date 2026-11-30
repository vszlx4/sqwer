<script lang="ts">
	// A row of phrases drifting sideways without end, a star between each. Two identical runs slide by half the track,
	// so the loop has no seam. Still under reduced motion; screen readers get the phrases once, as a list.
	type Props = {
		items: string[];
		/** Seconds for one run to pass. */
		seconds?: number;
		class?: string;
	};

	let { items, seconds = 60, class: className = '' }: Props = $props();

	// Each run repeats the phrases so it is wider than the widest screen.
	const run = $derived([...items, ...items, ...items]);
</script>

<div class={['marquee', className]} style:--marquee-time="{seconds}s">
	<ul class="sr-only">
		{#each items as item, i (i)}<li>{item}</li>{/each}
	</ul>
	<div class="window" aria-hidden="true">
		<div class="track">
			{#each [0, 1] as copy (copy)}
				<div class="run">
					{#each run as item, i (i)}<span class="item">{item}</span><span class="star">✦</span>{/each}
				</div>
			{/each}
		</div>
	</div>
</div>

<style>
	/* The text fades at both ends of a still window; a background set on the marquee stays whole. */
	.window {
		overflow: hidden;
		mask-image: linear-gradient(to right, transparent, #000 6%, #000 94%, transparent);
	}
	.track {
		display: flex;
		width: max-content;
		animation: marquee var(--marquee-time) linear infinite;
	}
	.run {
		display: flex;
		align-items: center;
		gap: var(--space-32);
		padding-right: var(--space-32);
		white-space: nowrap;
	}
	.star {
		font-size: 0.6em;
		opacity: 0.6;
	}
	@keyframes marquee {
		to {
			transform: translateX(-50%);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.track {
			animation: none;
		}
	}
</style>
