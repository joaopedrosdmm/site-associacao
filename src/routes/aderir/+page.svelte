<script lang="ts">
	import { association } from '#lib/association.ts';
	import {
		ArrowUpRight,
		Plus,
		Minus,
		Coffee,
		Check,
		ShieldCheck,
		ChevronDown
	} from '@lucide/svelte';
	import MembershipCosts from '#lib/components/MembershipCosts.svelte';
	import { euroShort } from '#lib/validation.ts';
	const quota = euroShort(association.fees.monthly),
		joining = euroShort(association.fees.joining);
	import { onMount } from 'svelte';
	let { data } = $props();
	// The donation and period controls need scripts; keep them disabled until the page is ready.
	let ready = $state(false);
	onMount(() => (ready = true));
	// Applications are made in QuotaGest; this page explains the fees and links there.
	let donationExpanded = $state(false);
	let donation = $state<number | undefined>(0);
	let periodicity = $state<'semestral' | 'anual'>('anual');
	const donationCents = $derived(Math.round((donation ?? 0) * 100));
</script>

<svelte:head
	><title>Torna-te sócio — {association.name}</title><meta
		name="description"
		content={`Torna-te sócio de ${association.name}: quota de ${quota} por mês e joia única de ${joining}. Se quiseres, acrescenta uma doação única para o bairro.`}
	/></svelte:head
>
<div class="join-layout">
	<aside class="join-story">
		<a href="/" class="back-link">← Voltar ao bairro</a><span class="eyebrow"
			>Associação de moradores</span
		>
		<h1>O teu bairro.<br /><em>A tua associação.</em></h1>
		<p>
			Junta-te à {association.title}. Vamos dar mais força à voz dos vizinhos, lutar por um bairro
			melhor e por mais laços comunitários.
		</p>
		<div class="story-points">
			<span><Check size={17} /> Participa nos encontros do bairro</span><span
				><Check size={17} /> Ajuda a cuidar dos espaços comuns</span
			><span><Check size={17} /> Faz parte de uma voz coletiva</span>
		</div>
		<div class="story-coffee">
			<Coffee size={60} strokeWidth={1} />
			<p>Ser sócio: {quota} por mês.<br />Joia de inscrição: {joining}, uma única vez.</p>
		</div>
	</aside>
	<section class="join-form">
		<h2>Ser sócio:<br />{quota} por mês.</h2>
		<p class="muted">
			A adesão inclui a quota de sócio e uma joia de inscrição, paga uma única vez.
		</p>
		<div class="membership-fees" aria-label="Custos da adesão">
			<div><span>Quota de sócio</span><strong>{quota} / mês</strong></div>
			<div>
				<span>Joia de inscrição<small>Uma única vez</small></span><strong>{joining}</strong>
			</div>
		</div>
		<fieldset class="controls" disabled={!ready}>
			<legend class="visually-hidden">Doação e periodicidade</legend>
			<section class="donation-choice">
				<button
					type="button"
					class="donation-toggle"
					class:expanded={donationExpanded}
					aria-expanded={donationExpanded}
					aria-controls="donation-details"
					onclick={() => (donationExpanded = !donationExpanded)}
				>
					<span>{donationExpanded ? 'Ocultar opções de doação' : 'Saber mais sobre a doação'}</span>
					<ChevronDown size={18} aria-hidden="true" />
				</button>
				<div id="donation-details" hidden={!donationExpanded}>
					<h3 id="donation-heading">
						Doação para o bairro <span class="optional-label">Opcional</span>
					</h3>
					<p id="donation-note">
						Queres ajudar um pouco mais? Escolhe uma doação única, paga uma só vez com a primeira
						transferência. Podes ser sócio sem fazer uma doação.
					</p>
					<div class="dial">
						<button
							type="button"
							aria-label="Diminuir doação"
							disabled={(donation ?? 0) <= 0}
							onclick={() => (donation = Math.max(0, (donation ?? 0) - 1))}
							><Minus size={22} /></button
						><label
							><span class="visually-hidden">Doação em euros</span>
							<div>
								<input
									type="number"
									min="0"
									max="999"
									step="0.01"
									aria-describedby="donation-note"
									bind:value={donation}
									oninvalid={(event) => {
										// Reveal the field before native validation tries to focus it.
										donationExpanded = true;
										event.currentTarget.closest<HTMLDivElement>('#donation-details')!.hidden =
											false;
									}}
								/><span>€</span>
							</div>
							<small>uma única vez</small></label
						><button
							type="button"
							aria-label="Aumentar doação"
							disabled={(donation ?? 0) >= 999}
							onclick={() => (donation = Math.min(999, (donation ?? 0) + 1))}
							><Plus size={22} /></button
						>
					</div>
					<div class="quick-values">
						{#each [0, 5, 10, 20] as v}<button
								type="button"
								class:selected={(donation ?? 0) === v}
								aria-pressed={(donation ?? 0) === v}
								onclick={() => (donation = v)}>{v === 0 ? 'Sem doação' : `${v} €`}</button
							>{/each}
					</div>
				</div>
			</section>
			<h3 class="period-heading">Como preferes pagar?</h3>
			<p class="period-note">
				A doação, se a escolheres, é paga uma única vez, com a 1.ª transferência.
			</p>
			<div class="periods">
				<label class:selected={periodicity === 'semestral'}
					><input type="radio" bind:group={periodicity} value="semestral" />Semestral</label
				><label class:selected={periodicity === 'anual'}
					><input type="radio" bind:group={periodicity} value="anual" />Anual</label
				>
			</div>
		</fieldset>
		<MembershipCosts {donationCents} {periodicity} collapsible />
		<p class="fine-print">
			<ShieldCheck size={15} /> Só pagas após aprovação, por transferência bancária. Sem débito automático.
		</p>
		<div class="form-navigation">
			<a class="button" href={association.membershipUrl}
				>Inscrever-me na associação <ArrowUpRight size={18} aria-hidden="true" /></a
			>
		</div>
		<p class="help">
			A inscrição é feita no QuotaGest, a plataforma de gestão de sócios da associação. Precisas de
			ajuda? Escreve para
			<a href={'mailto:' + data.email}>{data.email}</a>.
		</p>
	</section>
</div>

<style>
	.join-layout {
		display: grid;
		grid-template-columns: 0.9fr 1.1fr;
		border-top: 1px solid #dddeda;
	}
	.join-story {
		background: #112d4a;
		color: white;
		padding: 35px 13% 60px;
	}
	.back-link {
		display: block;
		font-size: 11px;
		color: #c4d0d9;
		margin-bottom: 60px;
	}
	.join-story h1 {
		font-size: clamp(2.8rem, 4.3vw, 4.3rem);
		margin-bottom: 25px;
	}
	.join-story em {
		font-style: normal;
		color: #eab684;
	}
	.join-story > p {
		font-size: 14px;
		color: #becdd7;
	}
	.join-story .eyebrow {
		font-size: 11px;
	}
	.story-points {
		display: grid;
		gap: 18px;
		margin: 35px 0;
		font-size: 12px;
	}
	.story-points span {
		display: flex;
		gap: 10px;
		align-items: center;
	}
	.story-points :global(svg) {
		color: #eab684;
	}
	.story-coffee {
		border-top: 1px solid #ffffff25;
		padding: 35px 0;
		display: flex;
		align-items: center;
		gap: 20px;
		color: #eab684;
	}
	.story-coffee p {
		font-size: 13px;
		margin: 0;
	}
	.join-form {
		max-width: 730px;
		width: 100%;
		padding: 42px 11% 65px;
	}
	.join-form h2 {
		font-size: 2.6rem;
		margin-bottom: 16px;
	}
	.join-form .muted {
		font-size: 13px;
	}
	.membership-fees {
		border: 1px solid var(--line);
		border-radius: 8px;
		background: white;
		padding: 18px 20px;
		margin: 24px 0 32px;
		display: grid;
		gap: 20px;
	}
	.membership-fees > div {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		font-size: 13px;
	}
	.membership-fees strong {
		font-size: 18px;
		white-space: nowrap;
	}
	.membership-fees small {
		display: block;
		font-size: 11px;
		color: var(--muted);
		margin-top: 4px;
	}
	.donation-choice h3 {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 10px;
		font-size: 16px;
		margin-bottom: 12px;
	}
	.donation-choice {
		padding: 0;
		border: 0;
		background: transparent;
	}
	.donation-toggle {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		width: 100%;
		min-height: 48px;
		padding: 14px 16px;
		border: 1px solid var(--line);
		border-radius: 8px;
		font-size: 13px;
		font-weight: 600;
		text-align: left;
	}
	.donation-toggle:hover {
		background: #eef0eb;
	}
	.donation-toggle:focus-visible {
		outline: 2px solid var(--navy);
		outline-offset: 3px;
	}
	.donation-toggle.expanded {
		margin-bottom: 24px;
	}
	.donation-toggle.expanded :global(svg) {
		transform: rotate(180deg);
	}
	.optional-label {
		background: #eef0eb;
		border-radius: 20px;
		padding: 5px 10px;
		font-size: 11px;
		font-weight: 500;
		letter-spacing: 0;
	}
	#donation-details > p,
	.period-note {
		font-size: 12px;
		color: var(--muted);
		margin-bottom: 16px;
	}
	.dial {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin: 22px auto 18px;
		max-width: 350px;
	}
	.dial > button {
		border: 1px solid #cbd1d0;
		background: white;
		border-radius: 50%;
		width: 44px;
		height: 44px;
		flex-shrink: 0;
		display: grid;
		place-content: center;
	}
	.dial label {
		margin: 0;
		text-align: center;
	}
	.dial label > div {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 5px;
	}
	.dial input {
		width: 132px;
		font-size: 48px;
		font-weight: 500;
		padding: 0;
		text-align: center;
		background: transparent;
		border: 0;
		letter-spacing: -0.06em;
		margin: 0;
		appearance: textfield;
		-moz-appearance: textfield;
	}
	.dial input::-webkit-inner-spin-button,
	.dial input::-webkit-outer-spin-button {
		appearance: none;
		-webkit-appearance: none;
	}
	.dial label > div > span {
		font-size: 36px;
		font-weight: 350;
	}
	.dial small {
		font-size: 11px;
		font-weight: 400;
		color: #62717a;
	}
	.quick-values {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 10px;
	}
	.quick-values button {
		min-height: 44px;
		padding: 7px 18px;
		border: 1px solid #d5dcd9;
		border-radius: 30px;
		background: transparent;
		font-size: 12px;
	}
	.quick-values button.selected {
		background: #eab684;
		border-color: #eab684;
	}
	.period-heading {
		font-size: 14px;
		margin: 34px 0 12px;
	}
	.periods {
		display: flex;
		gap: 12px;
	}
	.periods label {
		display: flex;
		align-items: center;
		gap: 10px;
		border: 1px solid #d5dcd9;
		padding: 13px 18px;
		border-radius: 5px;
		flex: 1;
		font-size: 12px;
	}
	.periods .selected {
		border-color: #112d4a;
		background: #eef0eb;
	}
	.fine-print {
		font-size: 11px;
		line-height: 1.7;
		color: #596c79;
	}
	.fine-print :global(svg) {
		display: inline;
		margin-right: 3px;
		vertical-align: middle;
	}
	.form-navigation {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-top: 30px;
		gap: 20px;
	}
	.form-navigation > .button:last-child {
		margin-left: auto;
		min-width: 180px;
	}
	.controls {
		border: 0;
		margin: 0;
		padding: 0;
		min-width: 0;
	}
	.help {
		font-size: 11px;
		text-align: center;
		margin-top: 30px;
		color: #637480;
	}
	.help a {
		text-decoration: underline;
	}
	@media (max-width: 850px) {
		.join-layout {
			grid-template-columns: 1fr;
		}
		.join-story {
			padding: 22px 7% 24px;
		}
		.back-link {
			margin-bottom: 18px;
		}
		.join-story h1 {
			font-size: 2.2rem;
		}
		.join-story .story-points,
		.story-coffee {
			display: none;
		}
		.join-story > p {
			max-width: 500px;
		}
		/* Step 1 on small screens: title and costs only, so the decision is near the top. */
		.join-story:not(.compact) > p,
		.join-story:not(.compact) .eyebrow {
			display: none;
		}
		.join-form {
			max-width: none;
			padding: 26px 7% 55px;
		}
		.join-form h2 {
			font-size: 2.4rem;
		}
	}
</style>
