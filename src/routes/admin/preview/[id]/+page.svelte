<script lang="ts">
	import { association } from '#lib/association.ts';
	import { page } from '$app/state';
	import { adminSection } from '#lib/admin-presentation.ts';
	import ArticleBody from '#lib/components/ArticleBody.svelte';
	let { data } = $props();
</script>

<svelte:head><title>Pré-visualização privada — {association.name}</title></svelte:head>
<div class="wrap">
	<a
		href={'/admin/editor?id=' +
			data.item.id +
			'&section=' +
			encodeURIComponent(adminSection(page.url.searchParams.get('section')))}>← Editar</a
	>
	<p class="notice">Pré-visualização privada do rascunho</p>
	<ArticleBody content={data.item.draft} kind={data.item.kind} />{#if data.item.kind === 'offer'}<h2
		>
			{data.item.draft.benefit}
		</h2>
		<p>{data.item.draft.conditions}</p>
		<p>{data.item.draft.exclusions}</p>{/if}
</div>
