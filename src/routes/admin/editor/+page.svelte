<script lang="ts">
	import { association } from '#lib/association.ts';
	import { untrack, onMount, tick } from 'svelte';
	import { page } from '$app/state';
	import { adminSection, dashboardLink } from '#lib/admin-presentation.ts';
	import { goto, beforeNavigate } from '$app/navigation';
	import { api, ApiError } from '#lib/client.ts';
	import { draftSchema, categories, type Content } from '#lib/validation.ts';
	import { attachmentName } from '#lib/presentation.ts';
	import ArticleBody from '#lib/components/ArticleBody.svelte';
	let { data } = $props();
	const returnTo = $derived(dashboardLink(adminSection(page.url.searchParams.get('section'))));
	let ready = $state(false);
	onMount(() => {
		ready = true;
	});
	let content = $state<Content>(
		untrack(() =>
			draftSchema.parse(
				data.item?.draft ?? { title: 'Novo conteúdo', blocks: [{ type: 'paragraph', text: '' }] }
			)
		)
	);
	let kind = $state(untrack(() => data.kind)),
		providerId = $state(untrack(() => data.item?.providerId ?? ''));
	let representative = $state(
		untrack(() => ({
			name: data.item?.representative.name ?? '',
			number: data.item?.representative.number ?? '',
			confirmed: data.item?.representative.confirmed ?? false
		}))
	);
	let busy = $state(false),
		message = $state(''),
		preview = $state(false);
	const labels: Record<string, string> = {
		news: 'Notícia',
		activity: 'Atividade',
		provider: 'Negócio',
		offer: 'Oferta',
		page: 'Página',
		document: 'Documento'
	};
	let baseline = $state(
		untrack(() => JSON.stringify({ content, kind, providerId, representative }))
	);
	const dirty = $derived(
		JSON.stringify({ content, kind, providerId, representative }) !== baseline
	);
	let leaveDialog: HTMLDialogElement;
	let errorSummary = $state<HTMLDivElement>();
	let pendingDestination = $state('');
	let pendingFullLoad = $state(false);
	let fieldErrors = $state<Record<string, string>>({});
	const fieldIds = [
		'title',
		'summary',
		'author',
		'location',
		'starts',
		'ends',
		'time',
		'category',
		'businessEmail',
		'businessPhone',
		'website',
		'benefit',
		'conditions',
		'exclusions',
		'year',
		'attachments'
	];
	let bypass = false;
	beforeNavigate((navigation) => {
		if (bypass) {
			bypass = false; // Consume the permission for this navigation, including beforeunload.
			return;
		}
		if (!dirty && !busy) return;
		navigation.cancel();
		if (navigation.type === 'leave') return; // Only reload/tab close uses the native beforeunload warning.
		if (!navigation.to?.url) return;
		pendingDestination = navigation.to.url.href;
		pendingFullLoad = navigation.willUnload;
		leaveDialog.showModal();
	});
	async function showError(e: unknown) {
		message = e instanceof Error ? e.message : 'Não foi possível concluir.';
		fieldErrors = e instanceof ApiError ? e.fieldErrors : {};
		await tick();
		errorSummary?.focus();
		errorSummary?.scrollIntoView({ block: 'center' });
	}
	async function navigateAfterDecision(destination: string, fullLoad: boolean) {
		bypass = true;
		try {
			if (fullLoad) {
				window.location.assign(destination);
				// Keep the bypass until this document unloads; do not prompt a second time.
			} else {
				await goto(destination, { refreshAll: true });
				bypass = false;
			}
		} catch (e) {
			bypass = false;
			throw e;
		}
	}
	async function leave(saveDraft: boolean) {
		const destination = pendingDestination;
		const fullLoad = pendingFullLoad;
		leaveDialog.close();
		if (saveDraft) {
			await save(false, destination, fullLoad);
			return;
		}
		try {
			await navigateAfterDecision(destination, fullLoad);
		} catch (e) {
			await showError(e);
		}
	}
	async function save(publish: boolean, destination = returnTo, fullLoad = false) {
		busy = true;
		message = '';
		fieldErrors = {};
		try {
			await api('content-save', {
				id: data.item?.id,
				kind,
				providerId: providerId || undefined,
				content,
				publish,
				version: data.item?.version,
				...(kind === 'provider' ? { representative } : {})
			});
			baseline = JSON.stringify({ content, kind, providerId, representative });
			await navigateAfterDecision(destination, fullLoad);
		} catch (e) {
			await showError(e);
		} finally {
			busy = false;
		}
	}
	async function upload(e: Event, fileKind: 'image' | 'document', personIndex?: number) {
		const file = (e.target as HTMLInputElement).files?.[0];
		if (!file) return;
		busy = true;
		message = '';
		fieldErrors = {};
		try {
			const body = new FormData();
			body.set('kind', fileKind);
			body.set('file', file);
			const r = await fetch('/api/upload', { method: 'POST', body });
			const d = await r.json();
			if (!r.ok) throw new Error(d.message);
			if (personIndex !== undefined) content.people[personIndex].image = d.id;
			else if (fileKind === 'image') content.images.push(d.id);
			else content.attachments.push(d.id);
		} catch (e) {
			await showError(e);
		} finally {
			busy = false;
		}
	}
</script>

<svelte:head><title>Editar {labels[kind]} — {association.name}</title></svelte:head>
<div class="wrap" style="max-width:1000px">
	<a class="text-link" href={returnTo}>← Dashboard</a>
	<h1 style="font-size:3rem">{labels[kind]}</h1>
	<p>
		Guarda um rascunho, pré-visualiza e publica quando estiver pronto. A versão pública mantém-se
		até nova publicação.
	</p>
	{#if message}<div class="error" role="alert" tabindex="-1" bind:this={errorSummary}>
			<strong>Não foi possível guardar.</strong>
			<p>{message}</p>
			{#if Object.keys(fieldErrors).length}<ul>
					{#each Object.entries(fieldErrors) as [field, text]}<li>
							{text}
							{#if fieldIds.includes(field)}<button
									type="button"
									class="text-link"
									onclick={() => {
										const target = document.getElementById('field-' + field);
										if (target) {
											target.focus();
											target.scrollIntoView({ block: 'center' });
										}
									}}>Rever campo</button
								>{/if}
						</li>{/each}
				</ul>{/if}
		</div>{/if}
	<form
		class="form-card"
		onsubmit={(e) => {
			e.preventDefault();
			save(true);
		}}
	>
		<fieldset disabled={!ready || busy}>
			{#if ['news', 'activity'].includes(kind)}<label
					>Tipo<select bind:value={kind}
						><option value="news">Notícia</option><option value="activity">Atividade</option
						></select
					></label
				>{/if}
			<label
				>Título / nome comercial<input
					required
					maxlength="200"
					id="field-title"
					aria-invalid={!!fieldErrors.title}
					aria-describedby={fieldErrors.title ? 'error-title' : undefined}
					bind:value={content.title}
				/></label
			>{#if fieldErrors.title}<p id="error-title" class="error">{fieldErrors.title}</p>{/if}
			<label
				>Resumo<textarea
					required
					minlength="10"
					maxlength="400"
					id="field-summary"
					aria-invalid={!!fieldErrors.summary}
					aria-describedby={fieldErrors.summary ? 'error-summary' : undefined}
					bind:value={content.summary}></textarea></label
			>{#if fieldErrors.summary}<p id="error-summary" class="error">{fieldErrors.summary}</p>{/if}
			{#if ['news', 'activity', 'page'].includes(kind)}<label
					>Autoria pública<input
						maxlength="200"
						id="field-author"
						aria-invalid={!!fieldErrors.author}
						aria-describedby={fieldErrors.author ? 'error-author' : undefined}
						bind:value={content.author}
					/></label
				>{#if fieldErrors.author}<p id="error-author" class="error">
						{fieldErrors.author}
					</p>{/if}{/if}
			{#if ['activity', 'provider'].includes(kind)}<label
					>Local / zona ou morada<input
						required
						id="field-location"
						aria-invalid={!!fieldErrors.location}
						aria-describedby={fieldErrors.location ? 'error-location' : undefined}
						bind:value={content.location}
					/></label
				>{#if fieldErrors.location}<p id="error-location" class="error">
						{fieldErrors.location}
					</p>{/if}{/if}
			{#if ['activity', 'offer'].includes(kind)}<div class="form-grid">
					<label
						>Data de início<input
							required
							type="date"
							id="field-starts"
							aria-invalid={!!fieldErrors.starts}
							aria-describedby={fieldErrors.starts ? 'error-starts' : undefined}
							bind:value={content.starts}
						/></label
					>{#if fieldErrors.starts}<p id="error-starts" class="error">
							{fieldErrors.starts}
						</p>{/if}<label
						>Data de fim (opcional)<input
							type="date"
							id="field-ends"
							aria-invalid={!!fieldErrors.ends}
							aria-describedby={fieldErrors.ends ? 'error-ends' : undefined}
							bind:value={content.ends}
						/></label
					>{#if fieldErrors.ends}<p id="error-ends" class="error">
							{fieldErrors.ends}
						</p>{/if}{#if kind === 'activity'}<label
							>Hora (opcional, Lisboa)<input
								type="time"
								id="field-time"
								aria-invalid={!!fieldErrors.time}
								aria-describedby={fieldErrors.time ? 'error-time' : undefined}
								bind:value={content.time}
							/></label
						>{#if fieldErrors.time}<p id="error-time" class="error">{fieldErrors.time}</p>{/if}{/if}
				</div>{/if}
			{#if ['provider', 'offer'].includes(kind)}<label
					>Categoria<select
						required
						id="field-category"
						aria-invalid={!!fieldErrors.category}
						aria-describedby={fieldErrors.category ? 'error-category' : undefined}
						bind:value={content.category}
						><option value="">Selecionar</option>{#each categories as c}<option>{c}</option
							>{/each}</select
					></label
				>{#if fieldErrors.category}<p id="error-category" class="error">
						{fieldErrors.category}
					</p>{/if}{/if}
			{#if kind === 'provider'}<h2>Responsável — dados privados</h2>
				<label>Nome do responsável<input bind:value={representative.name} /></label><label
					>Número de sócio<input bind:value={representative.number} /></label
				><label class="check"
					><input type="checkbox" bind:checked={representative.confirmed} />Confirmei no QuotaGest a
					elegibilidade e representação deste negócio</label
				>
				<h2>Contactos comerciais públicos</h2>
				<p>Publica apenas os contactos escolhidos pelo estabelecimento.</p>
				<label
					>E-mail comercial<input
						type="email"
						id="field-businessEmail"
						aria-invalid={!!fieldErrors.businessEmail}
						aria-describedby={fieldErrors.businessEmail ? 'error-businessEmail' : undefined}
						bind:value={content.businessEmail}
					/></label
				>{#if fieldErrors.businessEmail}<p id="error-businessEmail" class="error">
						{fieldErrors.businessEmail}
					</p>{/if}<label
					>Telefone comercial<input
						id="field-businessPhone"
						aria-invalid={!!fieldErrors.businessPhone}
						aria-describedby={fieldErrors.businessPhone ? 'error-businessPhone' : undefined}
						bind:value={content.businessPhone}
					/></label
				>{#if fieldErrors.businessPhone}<p id="error-businessPhone" class="error">
						{fieldErrors.businessPhone}
					</p>{/if}<label
					>Website<input
						type="url"
						id="field-website"
						aria-invalid={!!fieldErrors.website}
						aria-describedby={fieldErrors.website ? 'error-website' : undefined}
						bind:value={content.website}
					/></label
				>{#if fieldErrors.website}<p id="error-website" class="error">
						{fieldErrors.website}
					</p>{/if}{/if}
			{#if kind === 'offer'}<label
					>Negócio<select required bind:value={providerId}
						><option value="">Selecionar</option>{#each data.providers as p}<option value={p.id}
								>{p.title.title}</option
							>{/each}</select
					></label
				><label
					>Tipo de benefício<select bind:value={content.benefitType}
						><option value="percentage">Percentagem</option><option value="fixed">Valor fixo</option
						><option value="other">Outra vantagem</option></select
					></label
				><label
					>Benefício<input
						required
						id="field-benefit"
						aria-invalid={!!fieldErrors.benefit}
						aria-describedby={fieldErrors.benefit ? 'error-benefit' : undefined}
						bind:value={content.benefit}
					/></label
				>{#if fieldErrors.benefit}<p id="error-benefit" class="error">
						{fieldErrors.benefit}
					</p>{/if}<label
					>Condições e serviços abrangidos<textarea
						required
						id="field-conditions"
						aria-invalid={!!fieldErrors.conditions}
						aria-describedby={fieldErrors.conditions ? 'error-conditions' : undefined}
						bind:value={content.conditions}></textarea></label
				>{#if fieldErrors.conditions}<p id="error-conditions" class="error">
						{fieldErrors.conditions}
					</p>{/if}<label
					>Exclusões e acumulação<textarea
						id="field-exclusions"
						aria-invalid={!!fieldErrors.exclusions}
						aria-describedby={fieldErrors.exclusions ? 'error-exclusions' : undefined}
						bind:value={content.exclusions}></textarea></label
				>{#if fieldErrors.exclusions}<p id="error-exclusions" class="error">
						{fieldErrors.exclusions}
					</p>{/if}
				<p>
					O cliente apresenta cartão ou número de sócio; a confirmação é feita presencialmente.
				</p>{/if}
			{#if kind === 'document'}<label
					>Categoria documental<select
						required
						id="field-category"
						aria-invalid={!!fieldErrors.category}
						aria-describedby={fieldErrors.category ? 'error-category' : undefined}
						bind:value={content.category}
						><option value="">Selecionar</option><option>Plano de Atividades</option><option
							>Estatutos</option
						><option>Regulamentos</option><option>Relatórios</option><option>Outros</option></select
					></label
				><label
					>Ano<input
						required
						pattern={'[0-9]{4}'}
						id="field-year"
						aria-invalid={!!fieldErrors.year}
						aria-describedby={fieldErrors.year ? 'error-year' : undefined}
						bind:value={content.year}
					/></label
				>{#if fieldErrors.year}<p id="error-year" class="error">{fieldErrors.year}</p>{/if}{/if}
			{#if kind === 'page' && data.item?.slug === 'orgaos-sociais'}<h2>Órgãos sociais</h2>
				{#each content.people as person, i}<div class="form-card">
						<label>Nome {i + 1}<input bind:value={person.name} /></label><label
							>Cargo {i + 1}<input bind:value={person.role} /></label
						><label>Órgão {i + 1}<input bind:value={person.group} /></label><label
							>Fotografia {i + 1}<input
								type="file"
								accept=".jpg,.png,.webp"
								onchange={(e) => upload(e, 'image', i)}
							/></label
						>{#if person.image}<img
								style="max-width:120px"
								src={'/media/' + person.image}
								alt={person.name}
							/>{/if}<button type="button" onclick={() => content.people.splice(i, 1)}
							>Remover pessoa {i + 1}</button
						>
					</div>{/each}<button
					type="button"
					class="button outline"
					onclick={() => content.people.push({ name: '', role: '', group: '', image: '' })}
					>Adicionar pessoa</button
				>{/if}
			{#if kind === 'page' && data.item?.slug === 'contactos'}<label
					>E-mail público<input
						type="email"
						id="field-businessEmail"
						aria-invalid={!!fieldErrors.businessEmail}
						aria-describedby={fieldErrors.businessEmail ? 'error-businessEmail' : undefined}
						bind:value={content.businessEmail}
					/></label
				><label
					>Telefone público<input
						id="field-businessPhone"
						aria-invalid={!!fieldErrors.businessPhone}
						aria-describedby={fieldErrors.businessPhone ? 'error-businessPhone' : undefined}
						bind:value={content.businessPhone}
					/></label
				><label
					>Morada pública<input
						id="field-location"
						aria-invalid={!!fieldErrors.location}
						aria-describedby={fieldErrors.location ? 'error-location' : undefined}
						bind:value={content.location}
					/></label
				>{/if}
			<h2>Texto</h2>
			{#each content.blocks as block, i}<div class="top-gap">
					<label
						>Tipo do bloco {i + 1}<select bind:value={block.type}
							><option value="paragraph">Parágrafo</option><option value="heading">Título</option
							><option value="bullet">Ponto de lista</option></select
						></label
					><label
						>Texto do bloco {i + 1}<textarea required maxlength="5000" bind:value={block.text}
						></textarea></label
					><button type="button" class="text-link" onclick={() => content.blocks.splice(i, 1)}
						>Remover bloco {i + 1}</button
					>
				</div>{/each}<button
				type="button"
				class="button outline"
				onclick={() => content.blocks.push({ type: 'paragraph', text: '' })}>Adicionar bloco</button
			>
			<h2>Imagens e documentos</h2>
			<label
				>Adicionar fotografia<input
					type="file"
					accept=".jpg,.jpeg,.png,.webp"
					onchange={(e) => upload(e, 'image')}
				/></label
			>{#each content.images as id, i}<div>
					<img style="max-width:180px" src={'/media/' + id} alt={'Imagem ' + (i + 1)} /><button
						type="button"
						onclick={() => content.images.splice(i, 1)}>Remover imagem {i + 1}</button
					>
				</div>{/each}
			<label
				>Adicionar PDF<input
					id="field-attachments"
					aria-invalid={!!fieldErrors.attachments}
					aria-describedby={fieldErrors.attachments ? 'error-attachments' : undefined}
					type="file"
					accept=".pdf"
					onchange={(e) => upload(e, 'document')}
				/></label
			>{#if fieldErrors.attachments}<p id="error-attachments" class="error">
					{fieldErrors.attachments}
				</p>{/if}{#each content.attachments as id, i}<p>
					<a href={'/media/' + id}>PDF {i + 1}</a>
					<label
						>Nome público do PDF {i + 1}<input
							maxlength="200"
							value={content.attachmentNames?.[id] ?? ''}
							placeholder={attachmentName(content, id)}
							oninput={(e) => {
								content.attachmentNames = {
									...content.attachmentNames,
									[id]: e.currentTarget.value
								};
							}}
						/></label
					>
					<button
						type="button"
						onclick={() => {
							content.attachments.splice(i, 1);
							if (content.attachmentNames) delete content.attachmentNames[id];
						}}>Remover PDF {i + 1}</button
					>
				</p>{/each}
			<div class="actions top-gap">
				<button class="button outline" type="button" onclick={() => save(false)}
					>Guardar rascunho</button
				><button class="button outline" type="button" onclick={() => (preview = !preview)}
					>Pré-visualizar</button
				><button class="button">Publicar</button>
			</div>
		</fieldset>
	</form>
	{#if preview}<section class="form-card top-gap" aria-label="Pré-visualização privada">
			<span class="eyebrow">Pré-visualização privada</span><ArticleBody
				{kind}
				{content}
			/>{#if kind === 'offer'}<h2>{content.benefit}</h2>
				<p>{content.conditions}</p>
				<p>{content.exclusions}</p>{/if}
		</section>{/if}
</div>

<dialog bind:this={leaveDialog} aria-labelledby="leave-title">
	<h2 id="leave-title">Tens alterações por guardar</h2>
	<p>Guarda um rascunho antes de sair ou continua a editar.</p>
	<div class="actions">
		<button class="button" onclick={() => leaveDialog.close()}>Continuar a editar</button>
		<button class="button outline" disabled={busy} onclick={() => leave(true)}
			>Guardar rascunho e sair</button
		>
		<button class="text-link" disabled={busy} onclick={() => leave(false)}
			>Descartar alterações</button
		>
	</div>
</dialog>

<style>
	dialog {
		border: 1px solid #ccd4da;
		border-radius: 12px;
		padding: 28px;
		max-width: min(560px, calc(100vw - 32px));
	}
	dialog::backdrop {
		background: #112d4a99;
	}
	dialog .actions {
		display: flex;
		gap: 12px;
		flex-wrap: wrap;
		margin-top: 24px;
	}
</style>
