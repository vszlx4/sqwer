<script lang="ts">
	// The brand icon (also the favicon). Paths fill with currentColor, so the parent sets its color.
	import svg from './squirble-icon.svg?raw';

	let { class: className = '' }: { class?: string } = $props();
</script>

<span class={['logo', className]} role="img" aria-label="squirble">{@html svg}</span>

<style>
	.logo {
		display: inline-flex;
	}
	.logo :global(svg) {
		display: block;
		width: auto;
		height: 100%;
	}
</style>
