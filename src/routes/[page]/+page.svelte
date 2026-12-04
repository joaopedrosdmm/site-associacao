<script lang="ts">
	import { association } from '#lib/association.ts';
	import { Mail, Phone, MapPin, ArrowUpRight } from '@lucide/svelte';
	import ContentCard from '#lib/components/ContentCard.svelte';
	import ArticleBody from '#lib/components/ArticleBody.svelte';
	import { categories } from '#lib/validation.ts';
	import { afterNavigate } from '$app/navigation';
	import { maxShown, newsQuery as query, pageSize } from '#lib/listing.ts';
	let { data } = $props();
	let category = $state('');
	const filtered = $derived(
		data.items.filter(
			(i) => data.page !== 'vantagens' || !category || i.content.category === category
		)
	);
	const typeLinks = [
		['', 'Todas'],
		['noticias', 'Notícias'],
		['atividades', 'Atividades']
	];
	// "Mostrar mais" lands on the first new card, so keyboard and screen-reader users keep their place.
	const firstNew = $derived(data.shown > pageSize ? data.shown - pageSize : -1);
	afterNavigate(({ to }) => {
		if (to?.url.hash === '#mais') document.getElementById('mais')?.focus();
	});
</script>

<svelte:head
	><title>{data.title} — {association.name}</title><meta
		name="description"
		content={data.institution?.content.summary ?? data.title}
	/></svelte:head
>
<div
	class="wrap"
	class:spacious={['associacao', 'contactos', 'mensagem-do-presidente'].includes(data.page)}
	class:advantages={data.page === 'vantagens'}
>
	{#if data.institution}<ArticleBody
			content={data.institution.content}
			kind="page"
			sections={data.page === 'plano-de-atividades'}
		/>{#if data.page === 'plano-de-atividades'}<div class="grid top-gap">
				{#each data.items as item}<ContentCard {item} level={2} />{:else}<p>
						O documento ainda não está disponível. Contacta a associação:
						<a class="text-link" href={'mailto:' + data.email}>{data.email}</a>.
					</p>{/each}
			</div>{/if}{#if data.page === 'contactos'}<div class="contact-details">
				{#if data.institution.content.businessEmail?.trim()}<a
						class="contact-item email"
						href={'mailto:' + data.institution.content.businessEmail}
					>
						<Mail size={24} aria-hidden="true" />
						<span class="contact-label">Escreve-nos</span>
						<strong>{data.institution.content.businessEmail}</strong>
						<span class="contact-action"
							>Enviar e-mail <ArrowUpRight size={18} aria-hidden="true" /></span
						>
					</a>{/if}
				{#if data.institution.content.businessPhone?.trim()}<a
						class="contact-item"
						href={'tel:' + data.institution.content.businessPhone?.replace(/\s/g, '')}
					>
						<Phone size={24} aria-hidden="true" />
						<span class="contact-label">Liga-nos</span>
						<strong>{data.institution.content.businessPhone}</strong>
						<span class="contact-note">Chamada para a rede móvel nacional</span>
						<span class="contact-action">Ligar <ArrowUpRight size={18} aria-hidden="true" /></span>
					</a>{/if}
				{#if data.institution.content.location?.trim()}<div class="contact-item">
						<MapPin size={24} aria-hidden="true" />
						<span class="contact-label">A nossa morada</span>
						<address>{data.institution.content.location}</address>
					</div>{/if}
			</div>{/if}
	{:else}<h1>{data.title}</h1>
		{#if data.page === 'privacidade'}<article class="prose">
				<h2>Informação sobre o tratamento de dados</h2>
				<p>
					A {association.name} trata dados para analisar candidaturas e comunicar sobre a associação.
					Os dados de identificação, morada, comprovativos e responsáveis comerciais são privados e acessíveis
					apenas à administração autorizada. Não publicamos uma lista de sócios.
				</p>
				<p>
					As novas inscrições de sócios são feitas no QuotaGest, que mantém o registo oficial de
					sócios, quotas e recibos. Inscrever-se não equivale a admissão. Este site não cria contas
					para candidatos ou sócios.
				</p>
				<p>
					As preferências de comunicação são opcionais e podem ser alteradas mediante contacto com a
					associação. Usamos cookies necessários ao acesso administrativo, sem publicidade ou
					análise de navegação nesta versão.
				</p>
				<p>
					Para questões sobre dados, contacta <a href={'mailto:' + data.email}>{data.email}</a>.
				</p>
			</article>
		{:else}
			{#if data.page === 'noticias'}<p class="lead">
					Histórias, encontros e novidades de {association.area}.
				</p>
				<div class="filters type-filter" role="group" aria-label="Tipo de publicação">
					{#each typeLinks as [value, label]}<a
							href={query(value)}
							aria-current={data.type === value ? 'page' : undefined}>{label}</a
						>{/each}
				</div>{/if}
			{#if data.page === 'vantagens'}<p class="lead">
					Benefícios exclusivos para sócios. Apresenta o cartão ou número de sócio no
					estabelecimento; a confirmação é feita presencialmente.
				</p>
				<div class="filters">
					<label
						>Categoria<select bind:value={category}
							><option value="">Todas as categorias</option>{#each categories as c}<option
									>{c}</option
								>{/each}</select
						></label
					>
				</div>{/if}
			<div class="grid top-gap">
				{#each filtered as item, i}<ContentCard
						{item}
						level={2}
						id={i === firstNew ? 'mais' : undefined}
					/>{:else}<p>
						{data.items.length
							? 'Não existem vantagens nesta categoria.'
							: data.page === 'vantagens'
								? 'Ainda não existem vantagens publicadas.'
								: 'Este conteúdo ainda não está disponível.'}
						{#if data.items.length}<button class="text-link" onclick={() => (category = '')}
								>Limpar filtro</button
							>{:else}Contacta a associação:
							<a class="text-link" href={'mailto:' + data.email}>{data.email}</a>.{/if}
					</p>{/each}
			</div>
			{#if data.page === 'noticias' && data.total > filtered.length}<p class="more top-gap">
					A mostrar {filtered.length} de {data.total}.
					{#if data.shown < maxShown}<a
							class="button outline"
							href={query(data.type, data.shown + pageSize) + '#mais'}>Mostrar mais</a
						>{/if}
				</p>{/if}
			{#if ['noticias', 'vantagens'].includes(data.page)}<div class="notice top-gap">
					{data.page === 'vantagens'
						? 'És sócio e representas um negócio? Envia uma proposta de vantagem gratuita para os sócios.'
						: 'Queres partilhar uma notícia ou atividade do bairro?'}
					Envia por e-mail à direção para
					<a class="text-link" href={'mailto:' + data.email}>{data.email}</a>.
				</div>{/if}
		{/if}{/if}
</div>

<style>
	.type-filter {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	.type-filter a {
		padding: 10px 16px;
		min-height: 44px;
		border: 1px solid var(--line);
		border-radius: 999px;
		font-size: 14px;
	}
	.type-filter a[aria-current='page'] {
		background: var(--navy);
		border-color: var(--navy);
		color: #fff;
	}
	.more {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 16px;
	}
	.spacious {
		padding: clamp(80px, 8vw, 120px) 8% clamp(88px, 10vw, 144px);
	}
	.spacious :global(h1),
	.advantages h1 {
		margin-bottom: 24px;
	}
	.advantages .lead {
		margin-bottom: 32px;
	}
	.spacious :global(.lead) {
		max-width: 52ch;
		line-height: 1.7;
	}
	/* Institutional pages: images share the text column and the same rhythm as the paragraphs. */
	.spacious :global(.article-image) {
		max-width: min(100%, 62ch);
		max-height: none;
		margin: 40px 0 0;
		border: 1px solid var(--line);
	}
	.spacious :global(.prose) {
		max-width: 62ch;
		margin-top: 40px;
	}
	.spacious :global(.prose p) {
		margin-bottom: 2em;
	}
	.contact-details {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 20px;
		margin-top: 48px;
	}
	.contact-item {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 12px;
		padding: clamp(24px, 2.5vw, 36px);
		border: 1px solid var(--line);
		border-radius: 12px;
		background: white;
	}
	.contact-item.email {
		background: var(--navy);
		border-color: var(--navy);
		color: white;
	}
	.contact-item > :global(svg) {
		margin-bottom: 20px;
	}
	.contact-label {
		font-size: 13px;
	}
	.contact-item strong,
	.contact-item address {
		font-size: clamp(18px, 1.6vw, 22px);
		font-style: normal;
		font-weight: 550;
		line-height: 1.5;
		overflow-wrap: anywhere;
	}
	.contact-note {
		font-size: 12px;
		line-height: 1.6;
		color: var(--muted);
	}
	.contact-action {
		display: flex;
		align-items: center;
		gap: 12px;
		margin-top: auto;
		padding-top: 24px;
		font-size: 13px;
		font-weight: 600;
	}
	a.contact-item:hover .contact-action {
		text-decoration: underline;
		text-underline-offset: 4px;
	}
	@media (max-width: 760px) {
		.spacious {
			padding: 64px 8% 88px;
		}
		.contact-details {
			grid-template-columns: 1fr;
		}
		.contact-item > :global(svg) {
			margin-bottom: 8px;
		}
	}
	.filters {
		max-width: 360px;
		margin: 32px 0;
	}
</style>
