<script lang="ts">
	import { association } from '#lib/association.ts';
	import {
		ArrowUpRight,
		ArrowDown,
		MoveUpRight,
		Coffee,
		HeartHandshake,
		Store,
		Trees,
		MapPin
	} from '@lucide/svelte';
	import ContentCard from '#lib/components/ContentCard.svelte';
	import { euroShort } from '#lib/validation.ts';
	const quota = euroShort(association.fees.monthly),
		joining = euroShort(association.fees.joining);
	let { data } = $props();
</script>

<svelte:head>
	<title>{association.name} — {association.tagline}</title>
	<meta
		name="description"
		content={`Conhece a ${association.title}, as suas atividades e como ser sócio em ${association.area}.`}
	/>
	<meta property="og:title" content={`${association.name} — ${association.tagline}`} />
	<meta
		property="og:description"
		content="Por uma bica por mês, ajuda a fazer do teu bairro um lugar melhor."
	/>
	{#if association.shareImage}<meta
			property="og:image"
			content={new URL(association.shareImage, data.origin).href}
		/>{/if}
</svelte:head>
<section class="hero">
	<div class="hero-copy">
		<span class="eyebrow">{association.location}</span>
		<h1>Dá voz<br />ao teu<br /><em>bairro.</em></h1>
		<p>
			Junta-te à associação que representa<br class="desktop-break" /> os moradores de {association.area}.
		</p>
		<p class="hero-detail">Faz parte ativa da tua comunidade.</p>
		{#if association.features.membership}<a class="button sand" href="/aderir"
				>Torna-te sócio <ArrowUpRight size={19} /></a
			>
			<div class="hero-note">
				<Coffee size={16} /><span
					>Quota: {quota}/mês · Joia de inscrição: {joining}, uma única vez.</span
				>
			</div>{/if}
	</div>
	<div class="hero-visual">
		{#if data.photoAllowed}<img
				src={association.heroImage}
				alt={association.heroAlt}
				fetchpriority="high"
			/>{:else}<div class="hero-placeholder">{association.area}</div>{/if}
		<div class="photo-overlay"></div>
		<div class="photo-caption">
			<MapPin size={15} /><span
				>O Bairro acontece aqui<small
					>{data.photoAllowed ? association.heroCredit : association.location}</small
				></span
			>
		</div>
		<span class="photo-badge"
			>{#each association.badge as line, i}{#if i}<br />{/if}{line}{/each}</span
		>
	</div>
	<a class="hero-scroll" href="#trabalho"><ArrowDown size={14} /> Conhece o nosso trabalho</a>
</section>
<div class="community-strip">
	<span>Pequenos gestos. Um bairro melhor.</span><span><Trees size={17} /> Espaços cuidados</span
	><span><HeartHandshake size={17} /> Vizinhos mais próximos</span><span
		><Store size={17} /> Iniciativas locais</span
	>
</div>
<section class="results" id="trabalho">
	<div class="wrap">
		<div class="section-heading">
			<div>
				<span class="eyebrow">Fazer a diferença</span>
				<h2>Os nossos objetivos</h2>
			</div>
		</div>
		<div class="result-grid">
			<article>
				<span class="result-number">01 /</span>
				<div class="result-icon"><MoveUpRight size={35} strokeWidth={1} /></div>
				<h3>Mais voz</h3>
				<p>Representamos os moradores<br />junto das entidades locais.</p>
				<span class="result-label">REPRESENTAÇÃO</span>
			</article>
			<article>
				<span class="result-number">02 /</span>
				<div class="result-icon"><Trees size={35} strokeWidth={1} /></div>
				<h3>Um bairro melhor</h3>
				<p>Ruas mais cuidadas<br />e espaços para a comunidade</p>
				<span class="result-label">QUALIDADE DE VIDA</span>
			</article>
			<article>
				<span class="result-number">03 /</span>
				<div class="result-icon"><HeartHandshake size={35} strokeWidth={1} /></div>
				<h3>Mais vizinhança</h3>
				<p>Arraiais que juntam vizinhos.<br />{association.encounters}</p>
				<span class="result-label">COMUNIDADE</span>
			</article>
		</div>
		<a class="text-link" href="/plano-de-atividades"
			>Conhece as nossas propostas <ArrowUpRight size={17} /></a
		>
	</div>
</section>
{#if association.features.membership}<section class="join-band">
		<div class="wrap join-inner">
			<div class="join-copy">
				<span class="eyebrow">Uma pequena contribuição. Um compromisso em comum.</span>
				<h2>Por uma bica por mês,<br />faz o teu bairro melhor.</h2>
				<p>A partir de {quota}/mês, ajuda a dar continuidade ao que construímos juntos.</p>
				<a class="button sand" href="/aderir">Torna-te sócio <ArrowUpRight size={18} /></a><small
					>Escolhe contribuir mais, se puderes. Cada gesto conta.</small
				>
			</div>
			<div class="coffee-mark">
				<Coffee size={140} strokeWidth={0.8} /><span>{quota}<small>/ mês</small></span>
			</div>
		</div>
	</section>{/if}
<section class="wrap">
	<div class="section-heading">
		<div>
			<span class="eyebrow">A vida por aqui</span>
			<h2>Notícias e Atividades.</h2>
		</div>
		<a class="text-link" href="/noticias">Ver todas <ArrowUpRight size={17} /></a>
	</div>
	<div class="grid">
		{#each data.news as item}<ContentCard {item} />{/each}
	</div>
	<p class="top-gap">
		Tens uma notícia ou atividade para partilhar? Envia à direção para
		<a class="text-link" href={'mailto:' + data.email}>{data.email}</a>.
	</p>
</section>

<style>
	.hero {
		margin: 0 2.2%;
		display: grid;
		grid-template-columns: 1fr 1fr;
		position: relative;
		background: #112d4a;
		color: white;
		border-radius: 12px;
		overflow: hidden;
		min-height: 590px;
	}
	.hero-copy {
		padding: 65px 10% 68px;
	}
	.hero h1 {
		font-size: clamp(3.7rem, 6.6vw, 6.8rem);
		margin-bottom: 25px;
	}
	.hero h1 em {
		font-style: normal;
		color: #eab684;
	}
	.hero-copy > p {
		font-size: 19px;
		color: #e7edf1;
		line-height: 1.5;
	}
	.hero-copy .hero-detail {
		font-size: 13px;
		color: #b8c9d5;
		margin: 20px 0 27px;
	}
	.hero-note {
		display: flex;
		align-items: center;
		gap: 8px;
		font-size: 12px;
		color: #c8d3dc;
		margin-top: 17px;
	}
	.hero .eyebrow {
		font-size: 12px;
		color: #dce3e8;
		margin-bottom: 28px;
	}
	.hero-visual {
		position: relative;
		min-height: 580px;
		overflow: hidden;
	}
	.hero-visual > img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		position: absolute;
		object-position: 47% center;
	}
	.photo-overlay {
		position: absolute;
		inset: 0;
		background: linear-gradient(0deg, #112d4a99, transparent 50%);
	}
	.photo-caption {
		position: absolute;
		bottom: 36px;
		left: 32px;
		display: flex;
		align-items: start;
		gap: 8px;
		font-size: 13px;
	}
	.photo-caption small {
		display: block;
		font-size: 12px;
		margin-top: 5px;
		color: #e2e9ec;
	}
	.photo-badge {
		position: absolute;
		right: 25px;
		top: 28px;
		width: 124px;
		height: 124px;
		border-radius: 50%;
		background: #eab684;
		color: #112d4a;
		display: grid;
		place-content: center;
		text-align: center;
		font-size: 14px;
		font-weight: 700;
		line-height: 1.6;
		transform: rotate(12deg);
	}
	.hero-scroll {
		position: absolute;
		bottom: 20px;
		left: 5%;
		display: flex;
		gap: 8px;
		align-items: center;
		font-size: 12px;
		color: #b8c9d5;
	}
	.hero-placeholder {
		display: grid;
		place-content: center;
		font-size: clamp(2rem, 5vw, 80px);
		padding: 24px;
		text-align: center;
		overflow-wrap: anywhere;
		background: #eab684;
		color: #112d4a;
		height: 100%;
	}
	.community-strip {
		display: flex;
		justify-content: space-between;
		align-items: center;
		padding: 24px 7%;
		border-bottom: 1px solid #dddeda;
		font-size: 12px;
	}
	.community-strip > span {
		display: flex;
		gap: 9px;
		align-items: center;
	}
	.community-strip > span:first-child {
		font-weight: 650;
	}
	.results {
		background: #edf0e9;
	}
	.result-grid {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 0;
		margin: 45px 0 30px;
	}
	.result-grid article {
		padding: 0 32px;
		border-left: 1px solid #cbd3ce;
		position: relative;
	}
	.result-grid article:first-child {
		padding-left: 0;
		border-left: none;
	}
	.result-number {
		position: absolute;
		top: 5px;
		right: 28px;
		font-size: 11px;
		color: #56675c;
	}
	.result-icon {
		height: 62px;
	}
	.result-grid h3 {
		font-size: 20px;
		margin-bottom: 12px;
	}
	.result-grid p {
		font-size: 13px;
		color: #566471;
		max-width: 300px;
		margin-bottom: 24px;
	}
	.result-label {
		font-size: 11px;
		font-weight: 600;
		letter-spacing: 0.13em;
	}
	.join-copy h2 {
		margin-bottom: 24px;
	}
	.join-copy > p {
		margin-bottom: 28px;
	}
	.join-band {
		background: #112d4a;
		color: white;
	}
	.join-inner {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 48px;
	}
	.join-band h2 {
		font-size: clamp(2.3rem, 4vw, 4rem);
	}
	.join-band p {
		font-size: 14px;
		color: #c1cfd8;
		max-width: 48ch;
	}
	.join-band small {
		display: block;
		font-size: 12px;
		color: #bdcbd5;
		margin-top: 20px;
	}
	.join-band .eyebrow {
		font-size: 11px;
	}
	.coffee-mark {
		margin-right: 50px;
		display: flex;
		align-items: center;
		flex-direction: column;
		color: #eab684;
	}
	.coffee-mark > span {
		font-size: 70px;
		font-weight: 350;
		line-height: 1.2;
	}
	.coffee-mark small {
		display: inline;
		font-size: 20px;
		color: #eab684;
	}
	@media (min-width: 1500px) {
		.hero {
			max-width: 1430px;
			margin: auto;
		}
		.hero-copy {
			padding-left: 75px;
		}
	}
	@media (max-width: 1000px) {
		.hero-copy {
			padding: 50px 9% 70px;
		}
		.hero {
			min-height: 550px;
		}
		.hero-visual {
			min-height: 550px;
		}
		.hero h1 {
			font-size: 4.6rem;
		}
		.hero-copy > p {
			font-size: 16px;
		}
		.hero-copy .hero-detail {
			font-size: 12px;
		}
		.result-grid article {
			padding: 0 22px;
		}
	}
	@media (max-width: 760px) {
		.hero {
			grid-template-columns: 1fr;
			margin: 0 4%;
			border-radius: 8px;
		}
		.hero-copy {
			padding: 38px 8% 32px;
		}
		.hero h1 {
			font-size: 4.4rem;
		}
		.hero-visual {
			min-height: 310px;
		}
		.hero-copy > p {
			font-size: 17px;
		}
		.hero-scroll {
			display: none;
		}
		.hero .eyebrow {
			font-size: 12px;
			margin-bottom: 25px;
		}
		.photo-caption {
			bottom: 20px;
			left: 22px;
		}
		.photo-badge {
			width: 96px;
			height: 96px;
			font-size: 11px;
		}
		/* Wrap instead of a horizontal scroll region, so nothing is cut off on phones. */
		.community-strip {
			flex-wrap: wrap;
			justify-content: flex-start;
			gap: 12px 22px;
			padding: 22px 6%;
		}
		.community-strip > span:first-child {
			display: none;
		}
		.result-grid {
			grid-template-columns: 1fr;
			gap: 30px;
			margin: 30px 0;
		}
		.result-grid article {
			border: 0;
			border-top: 1px solid #cbd3ce;
			padding: 24px 0 0 !important;
		}
		.result-grid p {
			max-width: none;
		}
		.result-number {
			top: 26px;
			right: 10px;
		}
		.result-icon {
			height: 50px;
		}
		.join-inner {
			gap: 25px;
		}
		.coffee-mark {
			display: none;
		}
		.join-band .eyebrow {
			line-height: 1.8;
			max-width: 280px;
		}
		.join-band h2 {
			font-size: 2.5rem;
		}
		.desktop-break {
			display: none;
		}
	}
</style>
