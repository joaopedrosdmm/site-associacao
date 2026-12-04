<script>
	import { association } from '#lib/association.ts';
	import { page } from '$app/state';
</script>

<svelte:head><title>{page.status} — {association.name}</title></svelte:head>
<div class="wrap">
	<span class="eyebrow">{association.name}</span>
	<h1>
		{page.status === 404
			? 'Esta rua não vai dar a lado nenhum.'
			: page.status === 403
				? 'Esta área está reservada.'
				: 'Não foi possível continuar.'}
	</h1>
	<p class="lead">
		{page.error?.message && !/^(Error: \d+|Not Found|Internal Error)$/.test(page.error.message)
			? page.error.message
			: page.status === 404
				? 'A página que procuras não existe ou mudou de endereço.'
				: 'Tenta novamente daqui a pouco.'}
	</p>
	<div class="actions">
		<a class="button" href="/">Voltar ao bairro</a>
	</div>
</div>
