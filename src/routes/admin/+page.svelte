<script lang="ts">
	import { association } from '#lib/association.ts';
	import { onMount, tick } from 'svelte';
	let ready = $state(false);
	onMount(() => {
		ready = true;
	});
	import { api } from '#lib/client.ts';
	import { page } from '$app/state';
	import {
		adminSections,
		adminSection,
		dashboardLink,
		applicationStates,
		auditLabel
	} from '#lib/admin-presentation.ts';
	import { applicationRef, lisbonDateTime } from '#lib/presentation.ts';
	import { refreshAll, goto } from '$app/navigation';
	import ApplicationReview from '#lib/components/ApplicationReview.svelte';
	let { data } = $props();
	const tab = $derived(adminSection(page.url.searchParams.get('section')));
	let menuOpen = $state(false),
		status = $state(''),
		applicationSearch = $state(''),
		applicationState = $state('');
	function selectTab(name: string) {
		return goto(dashboardLink(name));
	}
	const sectionQuery = $derived('&section=' + encodeURIComponent(tab));
	const filteredApplications = $derived(
		data.applications.filter(
			(a) =>
				(!applicationState || a.state === applicationState) &&
				[a.details.name, a.email, a.id, applicationRef(a.id)]
					.join(' ')
					.toLocaleLowerCase('pt')
					.includes(applicationSearch.trim().toLocaleLowerCase('pt'))
		)
	);
	// Long lists show 25 at a time; the count starts again when the section or a filter changes.
	const step = 25;
	let limit = $derived.by(() => {
		void [tab, applicationSearch, applicationState, search, status];
		return step;
	});
	// New rows appear above the button, so focus moves to the first of them.
	async function showMore() {
		const first = limit;
		limit += step;
		await tick();
		document.querySelectorAll<HTMLElement>('[data-row]')[first]?.focus();
	}
	let search = $state(''),
		code = $state(''),
		busy = $state(false),
		message = $state('');
	const tabs = adminSections;
	const labels: Record<string, string> = {
		news: 'Notícia',
		activity: 'Atividade',
		provider: 'Negócio',
		offer: 'Oferta',
		page: 'Página',
		document: 'Documento'
	};
	const selected = $derived(
		data.content.filter(
			(c) =>
				(tab === 'Notícias e atividades'
					? ['news', 'activity']
					: tab === 'Vantagens locais'
						? ['provider', 'offer']
						: tab === 'Páginas'
							? ['page']
							: tab === 'Documentos'
								? ['document']
								: []
				).includes(c.kind) &&
				c.draft.title.toLocaleLowerCase('pt').includes(search.trim().toLocaleLowerCase('pt')) &&
				(!status || (c.suspended ? 'withdrawn' : c.status) === status)
		)
	);
	async function action(name: string, body: unknown) {
		busy = true;
		message = '';
		try {
			const r = await api(name, body);
			message = r.warning ?? 'Guardado.';
			await refreshAll();
		} catch (e) {
			message = (e as Error).message;
		} finally {
			busy = false;
		}
	}
</script>

{#snippet more(total: number, of = 'de ' + total)}{#if total > limit}<p class="more">
			A mostrar {limit}
			{of}.
			<button class="button outline" onclick={showMore}>Mostrar mais</button>
		</p>{/if}{/snippet}

<svelte:head><title>Dashboard — {association.name}</title></svelte:head>
<div class="wrap admin">
	<h1>Dashboard {association.name}</h1>
	{#if message}<p class="notice" role="status">{message}</p>{/if}
	{#if !data.verified}<form
			class="form-card"
			onsubmit={(e) => {
				e.preventDefault();
				action('second-factor', { code });
			}}
		>
			<h2>Segundo fator</h2>
			<p>
				Introduz o código da tua aplicação autenticadora. É diferente do código recebido por e-mail.
			</p>
			<p>
				Se perdeste o acesso à aplicação, pede a outro administrador que recupere o teu segundo
				fator.
			</p>
			<label
				>Código<input
					required
					pattern={'[0-9]{6}'}
					disabled={!ready}
					maxlength="6"
					inputmode="numeric"
					autocomplete="one-time-code"
					bind:value={code}
				/></label
			><button class="button" disabled={busy || !ready}>Verificar acesso</button>
		</form>
	{:else}
		<div class="dashboard-grid">
			<aside class="admin-sidebar">
				<button
					class="button outline sections-toggle"
					aria-expanded={menuOpen}
					aria-controls="admin-sections"
					onclick={() => (menuOpen = !menuOpen)}>Secções · {tab}</button
				>
				<div
					id="admin-sections"
					class="tabs"
					class:expanded={menuOpen}
					role="group"
					aria-label="Secções administrativas"
				>
					{#each tabs as name}<button
							class:chosen={tab === name}
							aria-current={tab === name ? 'page' : undefined}
							onclick={() => selectTab(name)}>{name}</button
						>{/each}
				</div>
			</aside>
			<section class="dashboard-content" aria-label={tab}>
				{#if tab === 'Visão geral'}<div class="grid">
						<div class="form-card">
							<h2>
								{data.applications.filter((a) => ['review', 'changes'].includes(a.state)).length}
							</h2>
							<p>Candidaturas em análise</p>
							<button class="text-link" onclick={() => selectTab('Candidaturas')}
								>Ver candidaturas</button
							>
						</div>
						<div class="form-card">
							<h2>{data.content.filter((c) => c.status === 'draft').length}</h2>
							<p>Rascunhos</p>
							<a class="button" href="/admin/editor?kind=news">Criar notícia</a>
						</div>
						<div class="form-card">
							<h2>{data.mail.length}</h2>
							<p>E-mails pendentes</p>
							<button class="text-link" onclick={() => selectTab('E-mails')}>Ver envios</button>
						</div>
					</div>
					<div class="actions top-gap">
						<a class="button outline" href="/admin/editor?kind=activity">Criar atividade</a><a
							class="button outline"
							href="/admin/editor?kind=provider">Criar negócio</a
						><a class="button outline" href="/admin/editor?kind=document">Adicionar documento</a>
					</div>
				{:else if tab === 'Candidaturas'}<h2>Candidaturas</h2>
					<div class="filters">
						<label
							>Pesquisar candidaturas<input
								type="search"
								bind:value={applicationSearch}
								placeholder="Nome, e-mail ou referência"
							/></label
						><label
							>Estado da candidatura<select bind:value={applicationState}
								><option value="">Todos os estados</option
								>{#each Object.entries(applicationStates) as [value, label]}<option {value}
										>{label}</option
									>{/each}</select
							></label
						><button
							class="button outline"
							onclick={() => {
								applicationSearch = '';
								applicationState = '';
							}}>Limpar filtros</button
						>
					</div>
					<p role="status">
						{filteredApplications.length} de {data.applications.length} candidaturas
					</p>
					{#each filteredApplications.slice(0, limit) as application (application.id)}<div
							data-row
							tabindex="-1"
						>
							<ApplicationReview {application} actors={data.actors} proofs={data.proofs} />
						</div>{:else}<p>Nenhuma candidatura nesta seleção.</p>{/each}
					{@render more(filteredApplications.length)}
				{:else if tab === 'E-mails'}<p>
						Envios pendentes ou falhados. Os códigos de acesso e confirmação exigem novo pedido pelo
						destinatário.
					</p>
					{#each data.mail.slice(0, limit) as mail}<article
							class="admin-row"
							data-row
							tabindex="-1"
						>
							<p>{mail.recipient} · {mail.subject} · {mail.attempts} tentativas</p>
							<button
								class="button"
								disabled={busy || !ready}
								onclick={() => action('mail-retry', { id: mail.id })}>Reenviar</button
							>
						</article>{/each}
					{@render more(data.mail.length)}
				{:else if tab === 'Auditoria'}{#each data.audit.slice(0, limit) as event}<p
							data-row
							tabindex="-1"
						>
							{lisbonDateTime(event.createdAt)} · {auditLabel(event.action)} · {event.target} · {data
								.actors[event.actor] || event.actor}
						</p>{/each}
					{@render more(data.audit.length, 'dos ' + data.audit.length + ' mais recentes')}
				{:else}<div class="actions">
						{#each tab === 'Notícias e atividades' ? ['news', 'activity'] : tab === 'Vantagens locais' ? ['provider', 'offer'] : tab === 'Documentos' ? ['document'] : [] as kind}<a
								class="button"
								href={'/admin/editor?kind=' + kind + sectionQuery}
								>Criar {labels[kind].toLowerCase()}</a
							>{/each}
					</div>
					<div class="filters">
						<label>Pesquisar conteúdos<input type="search" bind:value={search} /></label><label
							>Estado do conteúdo<select bind:value={status}
								><option value="">Todos os estados</option><option value="draft">Rascunho</option
								><option value="published">Publicado</option><option value="withdrawn"
									>Retirado</option
								></select
							></label
						><button
							class="button outline"
							onclick={() => {
								search = '';
								status = '';
							}}>Limpar filtros</button
						>
					</div>
					<p role="status">{selected.length} conteúdos nesta seleção</p>
					{#each selected.slice(0, limit) as item}<article
							class="admin-row content-row"
							data-row
							tabindex="-1"
						>
							<div class="row-info">
								<span class="tag">{labels[item.kind]}</span>
								<h2>{item.draft.title || 'Sem título'}</h2>
								<small>Atualizado em {lisbonDateTime(item.updatedAt)}</small>
								<p>
									{item.suspended
										? 'Retirado'
										: item.status === 'draft'
											? 'Rascunho'
											: 'Publicado'}{item.published && item.status === 'draft' && !item.suspended
										? ' · versão anterior continua pública'
										: ''}
								</p>
							</div>
							<div class="actions">
								<a class="button outline" href={'/admin/editor?id=' + item.id + sectionQuery}
									>Editar</a
								><a
									class="button outline"
									href={'/admin/preview/' + item.id + '?section=' + encodeURIComponent(tab)}
									>Pré-visualizar</a
								>{#if item.published && !item.suspended}<button
										class="button outline"
										disabled={busy || !ready}
										onclick={() =>
											action('content-withdraw', { id: item.id, version: item.version })}
										>Retirar publicação</button
									>{/if}
							</div>
						</article>{:else}<p>Sem conteúdos nesta seleção.</p>{/each}
					{@render more(selected.length)}
				{/if}
			</section>
		</div>{/if}
</div>

<style>
	.admin h1 {
		font-size: clamp(1.8rem, 4vw, 2.5rem);
	}
	.admin h2 {
		font-size: 1.25rem;
		margin: 8px 0;
	}
	.dashboard-grid {
		display: grid;
		grid-template-columns: 220px minmax(0, 1fr);
		gap: 32px;
		margin-top: 24px;
	}
	.dashboard-content {
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.tabs {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}
	.tabs button {
		text-align: left;
		padding: 12px;
		border: 0;
		border-radius: 6px;
		background: transparent;
	}
	.tabs .chosen {
		background: #112d4a;
		color: white;
	}
	.sections-toggle {
		display: none;
	}
	.actions,
	.filters {
		display: flex;
		gap: 12px;
		align-items: center;
		flex-wrap: wrap;
	}
	.filters {
		margin: 20px 0;
		align-items: end;
	}
	.filters label {
		flex: 1;
		min-width: 150px;
		margin: 0;
	}
	.admin-row {
		background: white;
		border: 1px solid #d5dcd9;
		border-radius: 6px;
		padding: 16px;
		margin: 12px 0;
	}
	.admin-row p {
		margin: 8px 0;
	}
	.admin-row .button {
		padding: 9px 12px;
		min-height: 44px;
		font-size: 13px;
	}
	.content-row .tag {
		padding: 3px 7px;
	}
	.content-row h2 {
		margin: 5px 0;
	}
	.content-row p {
		margin: 4px 0;
		font-size: 13px;
	}
	@media (min-width: 1000px) {
		.content-row {
			display: grid;
			grid-template-columns: minmax(0, 1fr) 180px;
			gap: 20px;
			align-items: center;
		}
		.content-row .actions {
			gap: 8px;
		}
	}
	@media (max-width: 850px) {
		.dashboard-grid {
			grid-template-columns: 1fr;
			gap: 20px;
		}
		.sections-toggle {
			display: block;
			width: 100%;
		}
		.tabs {
			display: none;
			margin-top: 8px;
		}
		.tabs.expanded {
			display: flex;
		}
	}
</style>
