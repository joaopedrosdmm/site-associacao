<script lang="ts">
	import { association } from '#lib/association.ts';
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { authClient } from '#lib/client.ts';
	let message = $state('A terminar sessão…');
	let busy = $state(false);
	async function logout() {
		busy = true;
		try {
			const result = await authClient.signOut();
			if (result.error) throw new Error('Não foi possível terminar a sessão. Tenta novamente.');
			await goto('/admin/login', { replace: true, refreshAll: true });
		} catch {
			message = 'Não foi possível terminar a sessão. Tenta novamente.';
		} finally {
			busy = false;
		}
	}
	// Reached only after the editor's navigation guard accepts leaving.
	onMount(() => {
		void logout();
	});
</script>

<svelte:head><title>Terminar sessão — {association.name}</title></svelte:head>
<div class="wrap">
	<h1>Terminar sessão</h1>
	<p role="status">{message}</p>
	<button class="button" disabled={busy} onclick={logout}>Tentar novamente</button>
</div>
