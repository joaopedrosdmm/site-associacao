<script lang="ts">
	import { untrack, tick } from 'svelte';
	import { applicationRef, calendarDate, lisbonDateTime } from '#lib/presentation.ts';
	import { historyLabel, applicationStates } from '#lib/admin-presentation.ts';
	import { api } from '#lib/client.ts';
	import { contribution, euro, firstPeriod, lisbonMonth } from '#lib/validation.ts';
	import { refreshAll } from '$app/navigation';
	import { association } from '#lib/association.ts';
	import type { applications } from '#lib/server/schema.ts';
	let {
		application: a,
		proofs,
		actors = {}
	}: {
		application: typeof applications.$inferSelect;
		actors?: Record<string, string>;
		proofs: { id: string; applicationId: string | null; createdAt: Date }[];
	} = $props();
	let corrections = $state(untrack(() => ({ ...a.details })));
	let correctionRevision = $state(untrack(() => a.history.length));
	// Suggest the first period from the approval month, as the public summary does; still editable.
	const suggest = () => firstPeriod(lisbonMonth(new Date()), a.details.periodicity);
	const suggested = untrack(suggest);
	let months = $state(suggested.months),
		start = $state(suggested.start),
		end = $state(suggested.end),
		confirmed = $state(false),
		number = $state(''),
		amount = $state(untrack(() => (a.amount ? a.amount / 100 : 0))),
		note = $state(''),
		message = $state(''),
		busy = $state(false);
	// The confirmation names the end date actually being submitted, not the original suggestion.
	const periodEnd = $derived(calendarDate(end) || 'a data indicada');
	const validMonths = $derived(Number.isInteger(months) && months >= 1 && months <= 12);
	const totals = $derived(validMonths ? contribution(a.details.monthly, months) : null);
	async function act(action: string) {
		if (action === 'approve' && !totals) {
			message = 'Indique um número inteiro de meses entre 1 e 12.';
			return;
		}
		busy = true;
		message = '';
		try {
			const r = await api('application-review', {
				id: a.id,
				action,
				note,
				start,
				end,
				months: action === 'approve' ? months : undefined,
				amount: action === 'approve' ? totals!.total : Math.round(amount * 100),
				number,
				confirmed,
				...(action === 'correct' ? { details: corrections, revision: correctionRevision } : {})
			});
			message = r.warning ?? 'Decisão guardada.';
			confirmed = false;
			await refreshAll();
			await tick();
			if (action === 'correct') {
				corrections = { ...a.details };
				({ start, end, months } = suggest());
			}
			correctionRevision = a.history.length;
		} catch (e) {
			message = (e as Error).message;
		} finally {
			busy = false;
		}
	}
	async function uploadProof(e: Event) {
		const file = (e.target as HTMLInputElement).files?.[0];
		if (!file) return;
		busy = true;
		message = '';
		try {
			const body = new FormData();
			body.set('file', file);
			body.set('kind', 'proof');
			body.set('applicationId', a.id);
			const r = await fetch('/api/upload', { method: 'POST', body });
			const d = await r.json();
			if (!r.ok) throw new Error(d.message);
			await refreshAll();
			message = 'Comprovativo guardado; recebimento ainda não confirmado.';
		} catch (e) {
			message = (e as Error).message;
		} finally {
			busy = false;
		}
	}
</script>

<details>
	<summary
		>{a.details.name} · {a.details.email} — {applicationStates[a.state] ?? a.state}<br /><small
			>{a.id} · Atualizada em {lisbonDateTime(a.updatedAt)}</small
		></summary
	>
	<p class="muted">Referência: {applicationRef(a.id)}</p>
	<div class="grid two">
		<div>
			<h3>Identificação e contactos privados</h3>
			<p>
				CC: {a.details.citizenCard}<br />NIF: {a.details.nif}<br />Nascimento: {calendarDate(
					a.details.birthDate
				) || a.details.birthDate}<br />Sexo: {a.details.sex || 'Não indicado'}<br />Passaporte: {a
					.details.passport || 'Não indicado'}
			</p>
			<p>
				{a.details.address}<br />{a.details.postcode}
				{a.details.locality}<br />{a.details.parish} · {a.details.municipality} · {a.details
					.district}<br />{a.details.country}<br />{a.details.phone}
			</p>
			<p>
				Preferências: e-mail {a.details.emailNews ? 'sim' : 'não'} · SMS {a.details.smsNews
					? 'sim'
					: 'não'} · WhatsApp {a.details.whatsapp ? 'sim' : 'não'}
			</p>
		</div>
		<div>
			<h3>Contribuição</h3>
			<p>{euro(a.details.monthly)}/mês · {a.details.periodicity}</p>
			{#if a.state === 'review'}<div class="form-grid">
					<label>Primeiro dia do período<input type="date" bind:value={start} /></label><label
						>Último dia do período<input type="date" bind:value={end} /></label
					><label
						>Número de meses de quota<input
							type="number"
							min="1"
							max="12"
							step="1"
							bind:value={months}
						/></label
					>
				</div>
				{#if totals}<p>
						Joia {euro(totals.joining)} + quota {euro(totals.quota)} + extra {euro(totals.extra)} =
						<b>{euro(totals.total)}</b>
					</p>{:else}<p class="error" role="alert">
						Indique um número inteiro de meses entre 1 e 12.
					</p>{/if}
				<label class="check"
					><input type="checkbox" bind:checked={confirmed} />Confirmei o período, o número de meses
					e o total. O primeiro período vai até {periodEnd}.</label
				><button
					class="button"
					disabled={busy || !confirmed || !start || !end || !validMonths}
					onclick={() => act('approve')}>Aprovar e enviar instruções</button
				>{:else if a.state === 'payment'}<label
					>Anexar comprovativo recebido por e-mail<input
						type="file"
						accept=".pdf,.jpg,.png,.webp"
						disabled={busy}
						onchange={uploadProof}
					/></label
				>
				<p>
					Período confirmado: {a.periodStart} a {a.periodEnd}<br />Montante esperado: {euro(
						a.amount!
					)}
				</p>
				<label
					>Montante recebido no banco (€)<input
						type="number"
						min="0"
						step="0.01"
						bind:value={amount}
					/></label
				><label>Número oficial do QuotaGest<input bind:value={number} /></label><label class="check"
					><input type="checkbox" bind:checked={confirmed} />Confirmei a admissão e o recebimento no
					banco; registei o sócio e pagamento no QuotaGest.</label
				><button
					class="button"
					disabled={busy || !confirmed || !number}
					onclick={() => act('activate')}>Concluir admissão</button
				>{/if}
		</div>
	</div>
	{#if ['review', 'changes'].includes(a.state)}<details>
			<summary>Registar correções recebidas por e-mail</summary>
			{#each [['name', 'Nome completo'], ['citizenCard', 'Identificação civil'], ['nif', 'NIF'], ['birthDate', 'Nascimento'], ['sex', 'Sexo'], ['passport', 'Passaporte'], ['country', 'País'], ['postcode', 'Código postal'], ['address', 'Morada'], ['locality', 'Localidade'], ['parish', 'Freguesia'], ['municipality', 'Concelho'], ['district', 'Distrito'], ['phone', 'Telefone']] as [field, label]}<label
					>{label}<input
						value={String(corrections[field as keyof typeof corrections])}
						onchange={(e) => {
							corrections = { ...corrections, [field]: e.currentTarget.value };
						}}
					/></label
				>{/each}
			<label
				>Contribuição mensal em cêntimos<input
					type="number"
					min={association.fees.monthly}
					step="1"
					bind:value={corrections.monthly}
				/></label
			><label
				>Periodicidade<select bind:value={corrections.periodicity}
					><option value="anual">Anual</option><option value="semestral">Semestral</option></select
				></label
			>
			<p>E-mail e consentimentos originais são preservados.</p>
			<button
				class="button outline"
				disabled={busy || !note}
				aria-describedby={'note-hint-' + a.id}
				onclick={() => act('correct')}>Guardar correções</button
			>
		</details>
		<hr class="divider" />
		<label
			>Mensagem privada ao candidato<textarea
				bind:value={note}
				aria-describedby={'note-hint-' + a.id}></textarea></label
		>
		<p class="muted" id={'note-hint-' + a.id}>
			Escreve uma mensagem para guardar correções, pedir correções ou recusar.
		</p>
		<div class="actions">
			<button
				class="button outline"
				disabled={busy || !note}
				aria-describedby={'note-hint-' + a.id}
				onclick={() => act('changes')}>Pedir correções</button
			><button
				class="button outline"
				disabled={busy || !note}
				aria-describedby={'note-hint-' + a.id}
				onclick={() => act('rejected')}>Não aprovar candidatura</button
			>
		</div>{/if}{#if message}<p class="notice" role="status">{message}</p>{/if}
	{#if ['payment', 'active'].includes(a.state)}<h3>Comprovativos privados</h3>
		{#each proofs.filter((p) => p.applicationId === a.id) as p}<p>
				<a class="text-link" href={'/media/' + p.id}
					>Comprovativo de {lisbonDateTime(p.createdAt)} ↗</a
				>
			</p>{/each}{/if}
	{#if a.number}<p>Número oficial: {a.number}</p>{/if}
	{#each a.history as entry}<p class="muted">
			{lisbonDateTime(entry.at)} · {historyLabel(entry.note)} · {actors[entry.actor] || entry.actor}
		</p>{/each}
</details>
