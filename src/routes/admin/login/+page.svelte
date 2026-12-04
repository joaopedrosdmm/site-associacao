<script lang="ts">
	import { association } from '#lib/association.ts';
	import { onMount } from 'svelte';
	let ready = $state(false);
	onMount(() => {
		ready = true;
	});
	import { authClient } from '#lib/client.ts';
	import { goto } from '$app/navigation';
	let email = $state(''),
		code = $state(''),
		sent = $state(false),
		busy = $state(false),
		message = $state('');
	async function submit() {
		busy = true;
		message = '';
		try {
			if (!sent) {
				const r = await authClient.emailOtp.sendVerificationOtp({ email, type: 'sign-in' });
				if (r.error)
					throw new Error('Não foi possível enviar. Tenta novamente dentro de alguns minutos.');
				sent = true;
			} else {
				const r = await authClient.signIn.emailOtp({ email, otp: code });
				if (r.error) throw new Error('Código inválido ou expirado.');
				await goto('/admin', { refreshAll: true });
			}
		} catch (e) {
			message = (e as Error).message;
		} finally {
			busy = false;
		}
	}
</script>

<svelte:head
	><title>Entrar — {association.name}</title><meta name="robots" content="noindex" /></svelte:head
>
<div class="wrap login">
	<span class="eyebrow">Administração</span>
	<h1>Administração {association.name}</h1>
	<p class="lead">
		Entra com o teu e-mail. Enviamos um código temporário, sem palavras-passe para decorar.
	</p>
	<form
		class="form-card"
		onsubmit={(e) => {
			e.preventDefault();
			submit();
		}}
	>
		<fieldset disabled={!ready}>
			<label
				>E-mail<input
					type="email"
					required
					autocomplete="email"
					bind:value={email}
					readonly={sent}
				/></label
			>{#if sent}<p class="notice">
					Se este e-mail tiver uma conta, receberá um código. Consulta também o spam.
				</p>
				<label
					>Código de 6 algarismos<input
						required
						pattern={'[0-9]{6}'}
						maxlength="6"
						inputmode="numeric"
						autocomplete="one-time-code"
						bind:value={code}
					/></label
				>{/if}{#if message}<p class="error" role="alert">{message}</p>{/if}<button
				class="button"
				disabled={busy}>{busy ? 'Aguarda…' : sent ? 'Entrar' : 'Receber código'}</button
			>{#if sent}<button
					type="button"
					class="button outline"
					onclick={() => {
						sent = false;
						code = '';
					}}>Alterar e-mail / reenviar</button
				>{/if}
		</fieldset>
	</form>
</div>

<style>
	.login {
		max-width: 760px;
	}
	.login h1 {
		font-size: clamp(2rem, 9vw, 3.4rem);
		overflow-wrap: anywhere;
	}
	.login .lead {
		font-size: 16px;
	}
	.form-card .button {
		margin: 8px 8px 0 0;
	}
</style>
