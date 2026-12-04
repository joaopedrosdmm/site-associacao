<script lang="ts">
	import { association } from '#lib/association.ts';
	import Share from '#lib/components/Share.svelte';
	import ContentCard from '#lib/components/ContentCard.svelte';
	let { data } = $props();
	const shareImage = $derived(
		data.item?.content?.images[0] ? '/media/' + data.item.content.images[0] : association.shareImage
	);
</script>

<svelte:head
	><title>{data.item?.content?.title ?? 'Vantagem indisponível'} — {association.name}</title><meta
		property="og:title"
		content={data.item?.content?.title ?? 'Vantagem indisponível'}
	/><meta
		property="og:description"
		content={data.item?.content?.summary ?? 'Esta vantagem já não está ativa.'}
	/><meta property="og:url" content={data.url} />{#if shareImage}<meta
			property="og:image"
			content={new URL(shareImage, data.url).href}
		/>{/if}
</svelte:head>
<div class="wrap">
	{#if !data.item}<div class="empty">
			<h1 style="font-size:3rem">Esta vantagem já não está ativa.</h1>
			<p>A oferta terminou ou foi retirada. Descobre outras vantagens disponíveis no bairro.</p>
			<a class="button" href="/vantagens">Ver vantagens locais</a>
		</div>{:else}{@const c = data.item.content!}<a class="text-link" href="/vantagens"
			>← Vantagens Locais</a
		>
		<p class="top-gap"><span class="tag">{c.category || 'Vantagem local'}</span></p>
		<h1>{c.title}</h1>
		<p class="lead">{c.summary}</p>
		<div class="grid two">
			<article class="prose">
				{#each c.images as id}<img
						style="width:100%;border-radius:10px;margin-bottom:24px"
						src={'/media/' + id}
						alt={c.title}
					/>{/each}{#each c.blocks as block}{#if block.type === 'heading'}<h2>
							{block.text}
						</h2>{:else}<p>{block.type === 'bullet' ? '• ' : ''}{block.text}</p>{/if}{/each}
			</article>
			<aside class="form-card">
				{#if data.item.kind === 'offer'}<span class="eyebrow">Exclusivo para sócios</span>
					<h2>{c.benefit}</h2>
					{#if data.provider?.content}
						<h3>Onde utilizar</h3>
						<a class="text-link" href={'/vantagens/' + data.provider.slug}
							>{data.provider.content.title} ↗</a
						>
						<p>{data.provider.content.location}</p>
						{#if data.provider.content.businessEmail}<p>
								<a href={'mailto:' + data.provider.content.businessEmail}
									>{data.provider.content.businessEmail}</a
								>
							</p>{/if}
						{#if data.provider.content.businessPhone}<p>
								<a href={'tel:' + data.provider.content.businessPhone}
									>{data.provider.content.businessPhone}</a
								>
							</p>{/if}
					{/if}
					<h3>Condições de utilização</h3>
					<p style="white-space:pre-wrap">{c.conditions}</p>
					{#if c.exclusions}<h3>Exclusões e acumulação</h3>
						<p>{c.exclusions}</p>{/if}
					<p>Válida desde {c.starts}{c.ends ? ' até ' + c.ends : '. Até retirada.'}</p>
					<div class="notice">
						Apresenta o teu cartão ou número de sócio ao estabelecimento. A confirmação é feita pelo
						prestador, presencialmente.
					</div>{:else}<h3>Encontra-nos no bairro</h3>
					<p>{c.location}</p>
					{#if c.businessEmail}<p>
							<a href={'mailto:' + c.businessEmail}>{c.businessEmail}</a>
						</p>{/if}{#if c.businessPhone}<p>
							<a href={'tel:' + c.businessPhone}>{c.businessPhone}</a>
						</p>{/if}{#if c.website}<a class="text-link" href={c.website} rel="noreferrer"
							>Visitar website ↗</a
						>{/if}{/if}
				<hr class="divider" />
				<Share title={c.title} url={data.url} />
			</aside>
		</div>
		{#if data.offers.length}<h2 class="top-gap">Vantagens deste negócio</h2>
			<div class="grid">
				{#each data.offers as item}<ContentCard {item} />{/each}
			</div>{/if}
		<div class="notice top-gap">
			Ainda não és sócio? <a class="text-link" href="/aderir">Junta-te à {association.name} ↗</a>
		</div>{/if}
</div>
