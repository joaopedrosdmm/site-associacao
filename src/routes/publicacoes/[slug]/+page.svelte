<script lang="ts">
	import { association } from '#lib/association.ts';
	import ArticleBody from '#lib/components/ArticleBody.svelte';
	import Share from '#lib/components/Share.svelte';
	let { data } = $props();
	const shareImage = $derived(
		data.item.content.images[0] ? '/media/' + data.item.content.images[0] : association.shareImage
	);
</script>

<svelte:head
	><title>{data.item.content.title} — {association.name}</title><meta
		name="description"
		content={data.item.content.summary}
	/><meta property="og:title" content={data.item.content.title} /><meta
		property="og:description"
		content={data.item.content.summary}
	/><meta property="og:url" content={data.url} />{#if shareImage}<meta
			property="og:image"
			content={new URL(shareImage, data.url).href}
		/>{/if}</svelte:head
>
<article class="wrap" style="max-width:950px">
	<a class="text-link" href={data.item.kind === 'document' ? '/documentacao' : '/noticias'}
		>← {data.item.kind === 'document' ? 'Documentação' : 'Notícias e Atividades'}</a
	>
	<div class="top-gap">
		<ArticleBody content={data.item.content} kind={data.item.kind} date={data.item.date} />
	</div>
	<div class="share-row"><Share title={data.item.content.title} url={data.url} /></div>
</article>

<style>
	.share-row {
		margin-top: 48px;
	}
</style>
