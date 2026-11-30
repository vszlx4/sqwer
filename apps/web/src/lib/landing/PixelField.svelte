<script lang="ts">
	import { onMount } from 'svelte';

	// Big square pixels in two tones over the whole box: soft regions of --pixel-block on --pixel-base with jagged,
	// cell-sized edges. A seeded value-noise field, so the pattern is the same on every visit; drawn once per size.
	type Props = {
		/** Cell size as a share of the box width; clamped to 16-32px. */
		cell?: number;
		/** Share of cells in the block tone, about 0 to 1. */
		coverage?: number;
		seed?: number;
		class?: string;
	};

	let { cell = 1 / 60, coverage = 0.27, seed = 7, class: className = '' }: Props = $props();

	let canvas: HTMLCanvasElement;

	// Integer hash to 0..1.
	function hash(x: number, y: number): number {
		let h = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0;
		h = Math.imul(h ^ (h >>> 13), 1274126177);
		return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
	}

	// Smooth value noise over a lattice `span` cells apart.
	function noise(x: number, y: number, span: number): number {
		const gx = Math.floor(x / span);
		const gy = Math.floor(y / span);
		const fx = x / span - gx;
		const fy = y / span - gy;
		const sx = fx * fx * (3 - 2 * fx);
		const sy = fy * fy * (3 - 2 * fy);
		const a = hash(gx, gy);
		const b = hash(gx + 1, gy);
		const c = hash(gx, gy + 1);
		const d = hash(gx + 1, gy + 1);
		return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
	}

	function draw() {
		const box = canvas.parentElement!.getBoundingClientRect();
		const ratio = Math.min(window.devicePixelRatio || 1, 2);
		const size = Math.round(Math.min(32, Math.max(16, box.width * cell)));
		const cols = Math.ceil(box.width / size);
		const rows = Math.ceil(box.height / size);
		canvas.width = Math.round(box.width * ratio);
		canvas.height = Math.round(box.height * ratio);
		const ctx = canvas.getContext('2d');
		if (!ctx) return;
		const style = getComputedStyle(canvas);
		ctx.scale(ratio, ratio);
		ctx.fillStyle = style.getPropertyValue('--pixel-base').trim();
		ctx.fillRect(0, 0, box.width, box.height);
		ctx.fillStyle = style.getPropertyValue('--pixel-block').trim();
		// Two octaves for soft regions, then a per-cell jitter that breaks the edges into single pixels.
		const threshold = 1 - coverage;
		for (let y = 0; y < rows; y++) {
			for (let x = 0; x < cols; x++) {
				const v = 0.7 * noise(x, y, 9) + 0.3 * noise(x + 101, y + 57, 4) + (hash(x + 911, y + 433) - 0.5) * 0.16;
				if (v > threshold) ctx.fillRect(x * size, y * size, size, size);
			}
		}
	}

	onMount(() => {
		let frame = 0;
		let last = '';
		const observer = new ResizeObserver(([entry]) => {
			const key = `${Math.round(entry.contentRect.width)}x${Math.round(entry.contentRect.height)}`;
			if (key === last) return;
			last = key;
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(draw);
		});
		observer.observe(canvas.parentElement!);
		return () => {
			cancelAnimationFrame(frame);
			observer.disconnect();
		};
	});
</script>

<div class={['pixel-field', className]} aria-hidden="true"><canvas bind:this={canvas}></canvas></div>

<style>
	.pixel-field {
		background: var(--pixel-base);
	}
	canvas {
		display: block;
		width: 100%;
		height: 100%;
	}
</style>
