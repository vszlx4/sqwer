<script lang="ts">
	import Icon, { type IconName } from '#lib/ui/Icon.svelte';
	import { isWordListId, LIST_LEVELS, WORD_LISTS } from '@squirble/content';
	import { settings, saveSettings, TIME_OPTIONS, WORD_OPTIONS } from '#lib/settings.svelte.ts';

	let { onchange }: { onchange: () => void } = $props();

	function update(fn: () => void) {
		fn();
		saveSettings();
		onchange();
	}

	const toggles: { key: 'punctuation' | 'numbers'; label: string; icon: IconName }[] = [
		{ key: 'punctuation', label: 'Punctuation', icon: 'at' },
		{ key: 'numbers', label: 'Numbers', icon: 'hash' }
	];

	const groups = (['English', 'Themed'] as const).map((name) => ({ name, lists: WORD_LISTS.filter((l) => l.group === name) }));
</script>

<div class="bar" role="toolbar" aria-label="Test settings">
	<div class="group">
		{#each toggles as t (t.key)}
			<button
				type="button"
				class="opt"
				aria-pressed={settings[t.key]}
				onclick={() => update(() => (settings[t.key] = !settings[t.key]))}
			>
				<Icon name={t.icon} size={15} />
				<span>{t.label}</span>
			</button>
		{/each}
	</div>

	<span class="sep" aria-hidden="true"></span>

	<div class="group" role="radiogroup" aria-label="Test mode">
		{#each [{ v: 'time', icon: 'clock' }, { v: 'words', icon: 'text' }] as const as m (m.v)}
			<button
				type="button"
				class="opt"
				role="radio"
				aria-checked={settings.mode === m.v}
				onclick={() => update(() => (settings.mode = m.v))}
			>
				<Icon name={m.icon} size={15} />
				<span>{m.v === 'time' ? 'Time' : 'Words'}</span>
			</button>
		{/each}
	</div>

	<span class="sep" aria-hidden="true"></span>

	<div class="group" role="radiogroup" aria-label={settings.mode === 'time' ? 'Seconds' : 'Word count'}>
		{#if settings.mode === 'time'}
			{#each TIME_OPTIONS as n (n)}
				<button
					type="button"
					class="opt num"
					role="radio"
					aria-checked={settings.time === n}
					aria-label={`${n} seconds`}
					onclick={() => update(() => (settings.time = n))}>{n}</button
				>
			{/each}
		{:else}
			{#each WORD_OPTIONS as n (n)}
				<button
					type="button"
					class="opt num"
					role="radio"
					aria-checked={settings.words === n}
					aria-label={`${n} words`}
					onclick={() => update(() => (settings.words = n))}>{n}</button
				>
			{/each}
		{/if}
	</div>

	<span class="sep" aria-hidden="true"></span>

	<label class="list">
		<Icon name="layers" size={15} />
		<span class="sr-only">Word list</span>
		<select
			value={settings.wordList}
			onchange={(e) => {
				const id = e.currentTarget.value;
				if (isWordListId(id)) update(() => (settings.wordList = id));
			}}
		>
			{#each groups as g (g.name)}
				<optgroup label={g.name}>
					{#each g.lists as l (l.id)}
						<option value={l.id}>{l.name} · {LIST_LEVELS[l.level - 1]}{l.mature ? ' · mature' : ''}</option>
					{/each}
				</optgroup>
			{/each}
		</select>
	</label>
</div>

<style>
	.bar {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: var(--space-4);
		padding: var(--space-6);
		border-radius: var(--radius);
		background: var(--surface);
		border: 1px solid var(--line);
	}
	.group {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}
	.sep {
		width: 1px;
		height: 20px;
		background: var(--line-strong);
		margin: 0 var(--space-6);
	}
	.opt {
		display: inline-flex;
		align-items: center;
		gap: var(--space-6);
		padding: var(--space-6) var(--space-12);
		border-radius: var(--radius);
		font-size: var(--fs-14);
		font-weight: var(--fw-regular);
		color: var(--ink-3);
		cursor: pointer;
		transition:
			color var(--dur-fast) var(--ease-out),
			background var(--dur-fast) var(--ease-out);
	}
	.opt:hover {
		color: var(--ink);
	}
	.opt[aria-pressed='true'],
	.opt[aria-checked='true'] {
		color: var(--on-accent);
		background: var(--accent);
	}
	.list {
		display: inline-flex;
		align-items: center;
		gap: var(--space-6);
		padding: 0 var(--space-4) 0 var(--space-12);
		color: var(--ink-3);
	}
	.list:hover,
	.list:focus-within {
		color: var(--ink);
	}
	.list select {
		padding: var(--space-6) var(--space-4);
		border-radius: var(--radius);
		background: transparent;
		color: inherit;
		font-size: var(--fs-14);
		font-weight: var(--fw-regular);
		cursor: pointer;
	}
	.num {
		font-family: var(--font-mono);
		font-size: var(--fs-14);
		min-width: 40px;
		justify-content: center;
	}
	@media (max-width: 560px) {
		.sep {
			display: none;
		}
		.opt {
			padding: var(--space-6) var(--space-10);
		}
	}
</style>
