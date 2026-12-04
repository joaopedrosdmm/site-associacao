<script lang="ts">
	import { association } from '#lib/association.ts';
	import { page } from '$app/state';
	let { children } = $props();
</script>

<svelte:head><meta name="robots" content="noindex,nofollow" /></svelte:head>
<div class="admin-shell">
	<header class="admin-header">
		<a href="/admin" class="admin-brand">{association.name} <span>Administração</span></a>
		<div class="admin-links">
			<a href="/">Ver site</a>{#if !['/admin/login', '/admin/logout'].includes(page.url.pathname)}<a
					href="/admin/logout">Sair</a
				>{/if}
		</div>
	</header>
	{@render children()}
</div>

<style>
	.admin-header {
		height: auto;
		min-height: 68px;
		padding: 14px 5%;
		gap: 16px;
		border-bottom: 1px solid #d5dcd9;
		max-width: none;
		flex-wrap: wrap;
	}
	.admin-brand {
		font-weight: 800;
	}
	.admin-brand span {
		font-size: 12px;
		font-weight: 400;
		margin-left: 12px;
	}
	.admin-links {
		display: flex;
		gap: 24px;
		font-size: 14px;
	}
	.admin-links a {
		padding: 8px 0;
	}
	.admin-shell :global(.wrap) {
		padding-top: 30px;
		padding-bottom: 40px;
	}
</style>
