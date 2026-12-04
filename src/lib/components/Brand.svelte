<script lang="ts">
	import { association } from '#lib/association.ts';
	import Mark from '#lib/components/Mark.svelte';
</script>

<a href="/" class="brand" aria-label={association.name + ' — página inicial'}
	>{#if association.showMark}<Mark />{:else}<span
			>{association.name}<small>{association.area.toUpperCase()}</small></span
		>{/if}</a
>
