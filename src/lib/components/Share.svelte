<script lang="ts">
	import { onMount } from 'svelte';
	let ready = $state(false);
	onMount(() => {
		ready = true;
	});
	import { Share2, Copy, Check } from '@lucide/svelte';
	let { title, url }: { title: string; url: string } = $props();
	let copied = $state(false),
		open = $state(false);
	async function share() {
		if (navigator.share) {
			try {
				await navigator.share({ title, url });
			} catch {
				/* Cancellation does not need an error. */
			}
		} else open = !open;
	}
	async function copy() {
		try {
			await navigator.clipboard.writeText(url);
			copied = true;
		} catch {
			open = true;
		}
	}
</script>

<div class="share">
	<button class="button outline small" disabled={!ready} onclick={share}
		><Share2 size={15} /> Partilhar</button
	>{#if open}<div class="share-menu">
			<a
				href={'https://wa.me/?text=' + encodeURIComponent(title + ' ' + url)}
				target="_blank"
				rel="noreferrer">Enviar por WhatsApp ↗</a
			><button onclick={copy}
				>{#if copied}<Check size={14} />{:else}<Copy size={14} />{/if}{copied
					? 'Ligação copiada'
					: 'Copiar ligação'}</button
			><input aria-label="Ligação para partilhar" readonly value={url} />
		</div>{/if}<span class="visually-hidden" aria-live="polite"
		>{copied ? 'Ligação copiada' : ''}</span
	>
</div>

<style>
	.share {
		position: relative;
	}
	.share-menu {
		position: absolute;
		top: 48px;
		left: 0;
		z-index: 10;
		width: 275px;
		padding: 18px;
		background: white;
		box-shadow: 0 6px 30px #112d4a20;
		border: 1px solid #ddd;
		border-radius: 8px;
	}
	.share-menu a,
	.share-menu button {
		font-size: 13px;
		display: flex;
		align-items: center;
		gap: 8px;
		margin: 8px 0;
		background: none;
		border: 0;
		padding: 5px 0;
	}
	.share-menu input {
		font-size: 11px;
	}
</style>
