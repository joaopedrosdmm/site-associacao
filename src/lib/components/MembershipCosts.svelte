<script lang="ts">
	import { euro, firstPeriod, lisbonMonth } from '#lib/validation.ts';
	import { association } from '#lib/association.ts';
	const { monthly, joining } = association.fees;
	import { onMount } from 'svelte';
	let {
		donationCents,
		periodicity,
		collapsible = false
	}: {
		donationCents: number;
		periodicity: 'semestral' | 'anual';
		collapsible?: boolean;
	} = $props();
	// Collapsed on small screens so the step's controls stay near the top; open on wide screens.
	let open = $state(false);
	onMount(() => (open = matchMedia('(min-width: 851px)').matches));
	// Estimate assumes approval this month; the board confirms the real period on approval.
	const approval = lisbonMonth(new Date());
	const period = $derived(firstPeriod(approval, periodicity));
	const months = $derived(period.months);
	const monthName = (month: number) =>
		new Intl.DateTimeFormat('pt-PT', { month: 'long', timeZone: 'UTC' }).format(
			new Date(Date.UTC(2000, month - 1, 1))
		);
	const range = $derived(
		(period.startMonth === period.endMonth
			? monthName(period.startMonth)
			: `${monthName(period.startMonth)} a ${monthName(period.endMonth)}`) + ` de ${period.year}`
	);
	const monthsLabel = $derived(months === 1 ? '1 mês' : `${months} meses`);
	// The donation is paid once, with the first transfer; later payments are the quota only.
	const totals = $derived(
		Number.isSafeInteger(donationCents) && donationCents >= 0 && donationCents <= 99900
			? {
					quota: monthly * months,
					extra: donationCents,
					joining,
					total: monthly * months + donationCents + joining
				}
			: null
	);
</script>

{#snippet summary()}
	<p class="period-note">
		Se a inscrição for aprovada em {monthName(approval.month)}, a 1.ª quota cobre {range}.
	</p>
	{#if totals}
		<dl>
			<div>
				<dt>Quota de sócio<small>{monthsLabel} × {euro(monthly)}</small></dt>
				<dd>{euro(totals.quota)}</dd>
			</div>
			<div>
				<dt>Doação opcional<small>Uma única vez</small></dt>
				<dd>{euro(totals.extra)}</dd>
			</div>
			<div>
				<dt>Joia de inscrição<small>Uma única vez, na admissão</small></dt>
				<dd>{euro(totals.joining)}</dd>
			</div>
		</dl>
		<div class="total"><span>1.ª transferência</span><strong>{euro(totals.total)}</strong></div>
		<p class="payment-note">
			Depois, só a quota: {euro(monthly * (periodicity === 'anual' ? 12 : 6))}
			{periodicity === 'anual' ? 'por ano, em janeiro' : 'por semestre, em janeiro e julho'}. O
			período e o valor a transferir são confirmados pela direção após aprovação.
		</p>
	{:else}
		<p>Indica uma doação entre 0 € e 999 € para veres o resumo.</p>
	{/if}
{/snippet}

<section class="cost-summary" class:collapsible aria-label="Resumo do pagamento">
	{#if collapsible}<details bind:open>
			<summary
				><span class="summary-title">Resumo do pagamento</span>
				{#if totals}<span class="summary-total">1.ª transferência: {euro(totals.total)}</span
					>{/if}</summary
			>
			{@render summary()}
		</details>{:else}<h3>Resumo do pagamento</h3>
		{@render summary()}{/if}
</section>

<style>
	.cost-summary {
		background: #f0f1ec;
		padding: 24px;
		border: 1px solid var(--line);
		border-radius: 8px;
		margin: 24px 0;
	}
	h3 {
		font-size: 16px;
		margin-bottom: 8px;
	}
	.cost-summary.collapsible {
		padding: 18px 20px;
		margin: 20px 0;
	}
	summary {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: 4px 16px;
		cursor: pointer;
		list-style: none;
	}
	summary::-webkit-details-marker {
		display: none;
	}
	/* Visible open/close cue: the native marker disappears with display: flex. */
	summary::after {
		content: '▾';
		font-size: 16px;
		transition: transform 0.2s;
	}
	details[open] summary::after {
		transform: rotate(180deg);
	}
	.summary-title {
		font-size: 16px;
		font-weight: 700;
	}
	.summary-total {
		font-size: 13px;
		font-weight: 650;
		margin-left: auto;
	}
	details[open] summary {
		margin-bottom: 8px;
	}
	p {
		font-size: 13px;
		line-height: 1.7;
		color: var(--muted);
		margin: 0;
	}
	dl {
		margin: 20px 0;
	}
	dl > div {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		margin: 16px 0;
	}
	dt {
		font-size: 12px;
	}
	dt small {
		display: block;
		font-size: 12px;
		color: var(--muted);
		margin-top: 5px;
	}
	dd {
		margin: 0;
		font-size: 14px;
		font-weight: 650;
		white-space: nowrap;
	}
	.total {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 16px;
		padding-top: 18px;
		border-top: 1px solid #cbd1d0;
		font-size: 12px;
		font-weight: 600;
	}
	.total strong {
		font-size: 26px;
		white-space: nowrap;
	}
	.payment-note {
		margin-top: 16px;
	}
	@media (max-width: 400px) {
		.cost-summary {
			padding: 20px;
		}
		.total {
			flex-wrap: wrap;
		}
	}
</style>
