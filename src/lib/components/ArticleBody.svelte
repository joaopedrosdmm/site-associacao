<script lang="ts">
	import { UserRound } from '@lucide/svelte';
	import { eventDate, eventPast, attachmentName } from '#lib/presentation.ts';
	import type { Content } from '#lib/validation.ts';
	let {
		content: c,
		kind,
		date,
		sections = false
	}: { content: Content; kind: string; date?: Date | null; sections?: boolean } = $props();
	type Block = Content['blocks'][number];
	// Sections mode: each heading opens a numbered area with its bullets; any other block goes
	// before the first area or after the areas as ordinary text.
	const layout = $derived.by(() => {
		const before: Block[] = [],
			after: Block[] = [],
			areas: { title: string; items: string[] }[] = [];
		for (const block of sections ? c.blocks : []) {
			const current = areas.at(-1);
			if (block.type === 'heading' && !after.length) areas.push({ title: block.text, items: [] });
			else if (block.type === 'bullet' && current && !after.length) current.items.push(block.text);
			else (areas.length ? after : before).push(block);
		}
		return { before, areas, after };
	});
	const numerals = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
</script>

{#snippet blocks(list: Block[])}
	<div class="prose">
		{#each list as block}{#if block.type === 'heading'}<h2>
					{block.text}
				</h2>{:else if block.type === 'bullet'}<ul><li>{block.text}</li></ul>{:else}<p
					style="white-space:pre-wrap"
				>
					{block.text}
				</p>{/if}{/each}
	</div>
{/snippet}

{#if ['news', 'activity'].includes(kind)}<span class="tag"
		>{kind === 'activity' ? 'Atividade' : 'Notícia'}</span
	>{/if}
<h1>{c.title}</h1>
<p class="lead">{c.summary}</p>
{#if c.author || date}<p class="meta">
		{#if c.author}Por {c.author}{/if}{#if c.author && date}
			·
		{/if}{#if date}Publicado em {new Date(date).toLocaleDateString('pt-PT', {
				timeZone: 'Europe/Lisbon'
			})}{/if}
	</p>{/if}
{#if kind === 'activity'}<div class="notice">
		<strong>Atividade: {eventDate(c)}{eventPast(c) ? ' · Já realizada' : ''}</strong>
		<p>{c.location}</p>
	</div>{/if}
{#each c.images as id}<img class="article-image" src={'/media/' + id} alt={c.title} />{/each}
{#if sections && layout.areas.length}
	{#if layout.before.length}{@render blocks(layout.before)}{/if}
	<div class="areas">
		{#each layout.areas as area, i}<section class="area">
				<h2>
					<span class="numeral" aria-hidden="true">{numerals[i] ?? i + 1}</span>{area.title}
				</h2>
				<ul>
					{#each area.items as item}<li>{item}</li>{/each}
				</ul>
			</section>{/each}
	</div>
	{#if layout.after.length}{@render blocks(layout.after)}{/if}
{:else}{@render blocks(c.blocks)}{/if}
{#if c.people.length}<div class="grid">
		{#each c.people as person}<article class="card">
				{#if person.image}<img
						class="portrait"
						src={'/media/' + person.image}
						alt={person.name}
					/>{:else}<div class="portrait placeholder" aria-hidden="true">
						<UserRound size={96} strokeWidth={1.2} />
					</div>{/if}
				<div class="card-body">
					<span class="tag">{person.group} · {person.role}</span>
					<h2>{person.name}</h2>
				</div>
			</article>{/each}
	</div>{/if}
{#if c.attachments.length}<section class="attachments">
		<h2>Documentos</h2>
		{#each c.attachments as id}<p>
				<a class="text-link" href={'/media/' + id}>{attachmentName(c, id)} (PDF) ↗</a>
			</p>{/each}
	</section>{/if}

<style>
	h1 {
		margin-bottom: 18px;
	}
	.lead {
		margin: 0;
	}
	.meta {
		margin: 14px 0 0;
		font-size: 14px;
		color: var(--muted);
	}
	/* Section titles inside an article stay well below the page title. */
	.prose h2,
	.attachments h2 {
		font-size: clamp(1.45rem, 2.3vw, 1.9rem);
		font-weight: 600;
		letter-spacing: -0.03em;
		line-height: 1.2;
		margin: 1.6em 0 0.6em;
	}
	.attachments {
		margin: 40px 0 0;
	}
	.attachments h2 {
		margin-top: 0;
	}
	.attachments p {
		margin: 0 0 10px;
	}
	/* Numbered areas (plan page): navy band with the numeral, then a dotted list. */
	.areas {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 24px;
		margin-top: 40px;
	}
	.area h2 {
		display: flex;
		align-items: center;
		gap: 18px;
		min-height: 88px;
		margin: 0;
		padding: 20px 28px;
		background: var(--navy);
		color: #fff;
		font-size: 18px;
		font-weight: 550;
		letter-spacing: 0;
		line-height: 1.3;
	}
	.numeral {
		flex: none;
		display: grid;
		place-items: center;
		width: 34px;
		height: 34px;
		border-radius: 50%;
		background: var(--sand);
		color: var(--navy);
		font-size: 13px;
		font-weight: 600;
	}
	.area ul {
		list-style: none;
		margin: 0;
		padding: 28px 32px 32px;
	}
	.area li {
		position: relative;
		padding-left: 22px;
		margin-bottom: 16px;
		font-size: 16px;
		line-height: 1.5;
		color: var(--muted);
	}
	.area li::before {
		content: '';
		position: absolute;
		left: 0;
		top: 0.6em;
		width: 6px;
		height: 6px;
		border-radius: 50%;
		background: var(--sand);
	}
	@media (max-width: 760px) {
		.areas {
			grid-template-columns: 1fr;
		}
		.area h2 {
			min-height: 0;
			padding: 18px 22px;
		}
		.area ul {
			padding: 22px 22px 16px;
		}
	}
	.placeholder {
		display: grid;
		place-items: center;
		background: #e4e9e5;
		color: #9aa9a1;
	}
	.prose {
		max-width: 70ch;
		margin-top: 32px;
	}
	.prose p {
		margin: 0 0 1.4em;
		line-height: 1.8;
	}
	/* Board photos are portraits of mixed framing (about 3:4); a 4:5 box keeps heads and
	   shoulders whole, and the crop leans to the upper third where faces sit. */
	.portrait {
		aspect-ratio: 4 / 5;
		width: 100%;
		height: auto; /* overrides the fixed .card img height */
		object-fit: cover;
		object-position: 50% 25%;
	}
	/* Natural size, left-aligned with the text: no letterbox around portrait or square images. */
	.article-image {
		display: block;
		width: auto;
		max-width: 100%;
		height: auto;
		max-height: 650px;
		margin: 20px 0;
		border-radius: 12px;
	}
</style>
