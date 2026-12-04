<script lang="ts">
	let { network }: { network: 'instagram' | 'facebook' } = $props();
</script>

<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" fill="none">
	{#if network === 'instagram'}
		<rect x="3" y="3" width="18" height="18" rx="5" stroke="currentColor" stroke-width="2" />
		<circle cx="12" cy="12" r="4" stroke="currentColor" stroke-width="2" />
		<circle cx="17.5" cy="6.5" r="1.2" fill="currentColor" />
	{:else}<path
			fill="currentColor"
			d="M14 22v-9h3l.5-4H14V7c0-1.2.4-2 2-2h2V1.4A24 24 0 0 0 15 1c-3 0-5 1.8-5 5v3H7v4h3v9z"
		/>{/if}
</svg>
