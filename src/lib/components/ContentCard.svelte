<script lang="ts">
	import { eventDate, eventPast } from '#lib/presentation.ts';
	import { ArrowUpRight, MapPin } from '@lucide/svelte';
	import { imageWidths } from '#lib/media.ts';
	let {
		item,
		level = 3,
		id
	}: {
		level?: 2 | 3;
		id?: string;
		item: {
			slug: string;
			kind: string;
			content: {
				title: string;
				summary: string;
				images: string[];
				location?: string;
				category?: string;
				benefit?: string;
				starts?: string;
				ends?: string;
				time?: string;
				year?: string;
			} | null;
			date?: Date | null;
		};
	} = $props();
	const path = $derived(
		item.kind === 'provider' || item.kind === 'offer' ? '/vantagens/' : '/publicacoes/'
	);
</script>

<a class="card content-card" {id} href={path + item.slug}>
	{#if item.kind === 'document'}<div class="document-mark" aria-hidden="true">
			PDF
		</div>{:else if item.content?.images[0]}<img
			src={'/media/' + item.content.images[0] + '?w=960'}
			srcset={imageWidths.map((w) => `/media/${item.content!.images[0]}?w=${w} ${w}w`).join(', ')}
			sizes="(max-width: 760px) 88vw, (max-width: 1100px) 30vw, 360px"
			alt=""
			loading="lazy"
		/>{:else}<div
			class="card-art"
			class:gold={item.kind === 'provider' || item.kind === 'offer'}
			aria-hidden="true"
		>
			<div class="house one"></div>
			<div class="house two"></div>
			<div class="house three"></div>
			<span>O BAIRRO SOMOS NÓS</span>
		</div>{/if}
	<div class="card-body">
		<span class="tag"
			>{item.kind === 'news'
				? 'Notícia'
				: item.kind === 'activity'
					? 'Atividade'
					: item.content?.category || 'Vantagem local'}</span
		>
		<svelte:element this={'h' + level}>{item.content?.title}</svelte:element>
		<p>{item.content?.summary}</p>
		{#if item.kind === 'activity'}<p class="event-date">
				{eventDate(item.content ?? {})}{eventPast(item.content ?? {}) ? ' · Já realizada' : ''}
			</p>{/if}
		{#if item.kind === 'document'}<p>{item.content?.year}</p>{/if}
		<div class="card-foot">
			{#if item.kind === 'document'}<span>Ver documento</span>{:else if item.content?.location}<span
					><MapPin size={14} />{item.content.location}</span
				>{:else}<span>Conhecer a história</span>{/if}<ArrowUpRight size={20} />
		</div>
	</div>
</a>

<style>
	.document-mark {
		padding: 20px 24px 0;
		font-weight: 700;
	}
	.event-date {
		font-weight: 600;
	}
	.content-card {
		transition: transform 0.2s;
		display: block;
	}
	.content-card:hover {
		transform: translateY(-4px);
	}
	.card-foot {
		display: flex;
		align-items: center;
		justify-content: space-between;
		font-size: 11px;
		margin-top: 28px;
	}
	.card-foot span {
		display: flex;
		gap: 7px;
		align-items: center;
	}
	.card-art {
		height: 200px;
		background: #dce4df;
		position: relative;
		overflow: hidden;
	}
	.card-art.gold {
		background: #eac8a7;
	}
	.house {
		position: absolute;
		bottom: 0;
		background: #112d4a;
		clip-path: polygon(0 30%, 60% 0, 100% 22%, 100% 100%, 0 100%);
	}
	.one {
		width: 160px;
		height: 110px;
		left: 10px;
		opacity: 0.25;
	}
	.two {
		width: 180px;
		height: 150px;
		left: 110px;
		opacity: 0.4;
	}
	.three {
		width: 150px;
		height: 75px;
		right: -20px;
		opacity: 0.2;
	}
	.card-art span {
		position: absolute;
		top: 27px;
		left: 26px;
		font-size: 11px;
		letter-spacing: 0.17em;
	}
	/* On phones the placeholder is a short band: the same art without the empty height. */
	@media (max-width: 760px) {
		.card-art {
			height: 72px;
		}
		.house {
			transform: scale(0.5);
			transform-origin: bottom left;
		}
		.card-art span {
			top: 14px;
		}
	}
</style>
