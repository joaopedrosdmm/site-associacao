<script lang="ts">
	import { association } from '#lib/association.ts';
	import '../app.css';
	import SocialIcon from '#lib/components/SocialIcon.svelte';
	import Brand from '#lib/components/Brand.svelte';
	import '@fontsource-variable/dm-sans';
	import { Menu, X, ArrowUpRight } from '@lucide/svelte';
	import { page } from '$app/state';
	import { afterNavigate } from '$app/navigation';
	import { onMount } from 'svelte';
	let ready = $state(false);
	onMount(() => {
		ready = true;
	});
	let { children, data } = $props();
	let menu = $state(false),
		about = $state(false);
	let aboutToggle = $state<HTMLButtonElement>();
	let aboutMenu = $state<HTMLDivElement>();
	let menuToggle = $state<HTMLButtonElement>();
	afterNavigate(() => {
		menu = false;
		about = false;
	});
	function closeWithEscape(e: KeyboardEvent) {
		if (e.key === 'Escape') {
			if (about) {
				about = false;
				aboutToggle?.focus();
			} else if (menu) {
				menu = false;
				menuToggle?.focus();
			}
		}
	}
	const nav = [
		['Notícias e Atividades', '/noticias'],
		['Contactos', '/contactos']
	];
	const aboutLinks = [
		['A Associação', '/associacao'],
		['Órgãos Sociais', '/orgaos-sociais'],
		['Plano de Atividades', '/plano-de-atividades'],
		['Mensagem do Presidente', '/mensagem-do-presidente'],
		['Documentação', '/documentacao']
	];
	const joinLinks = [
		...(association.features.membership ? [['Torna-te sócio', '/aderir']] : []),
		...nav
	];
	const isCurrent = (href: string) =>
		page.url.pathname === href || page.url.pathname.startsWith(href + '/');
	const aboutCurrent = $derived(aboutLinks.some(([, href]) => isCurrent(href)));
</script>

<svelte:head><meta name="theme-color" content="#112d4a" /></svelte:head>
<a class="skip" href="#main">Saltar para o conteúdo</a>
<svelte:window
	onkeydown={(e) => {
		if ((e.target as HTMLElement)?.closest('header')) closeWithEscape(e);
	}}
	onclick={(e) => {
		// Only the floating desktop submenu closes on outside clicks; inside the open mobile menu
		// it sits in the flow, and closing it would move the links under the pointer.
		if (!menu && about && !aboutMenu?.contains(e.target as Node)) about = false;
	}}
/>
{#if !page.url.pathname.startsWith('/admin')}<header>
		<Brand />
		<div class="header-actions">
			{#if association.features.membership}<a class="button small" href="/aderir"
					>Torna-te sócio <ArrowUpRight size={16} /></a
				>{/if}{#if ready}<button
					class="menu-button icon-button"
					aria-label={menu ? 'Fechar menu' : 'Abrir menu'}
					bind:this={menuToggle}
					aria-controls="main-navigation"
					aria-expanded={menu}
					onclick={() => (menu = !menu)}
					>{#if menu}<X />{:else}<Menu />{/if}</button
				>{:else}<!-- Before hydration the menu icon jumps to the footer's full page list. --><a
					class="menu-button icon-button"
					href="#footer-nav"
					aria-label="Menu: ir para a lista de páginas"><Menu /></a
				>{/if}
		</div>
		<nav id="main-navigation" class:open={menu} aria-label="Navegação principal">
			<div
				class="about-menu"
				bind:this={aboutMenu}
				onfocusout={(e) => {
					// Focus moving to another element closes the floating submenu (keyboard Tab included).
					const next = e.relatedTarget as Node | null;
					if (!menu && next && !aboutMenu?.contains(next)) about = false;
				}}
			>
				<button
					class="about-toggle"
					class:current={aboutCurrent}
					bind:this={aboutToggle}
					disabled={!ready}
					aria-expanded={about}
					aria-controls="about-links"
					aria-current={aboutCurrent ? 'true' : undefined}
					onclick={() => (about = !about)}>Sobre Nós ▾</button
				>{#if about}<div id="about-links" class="about-links">
						{#each aboutLinks as [label, href]}<a
								{href}
								aria-current={isCurrent(href) ? 'page' : undefined}>{label}</a
							>{/each}
					</div>{/if}
			</div>
			{#each nav as [label, href]}<a
					class:current={isCurrent(href)}
					aria-current={isCurrent(href) ? 'page' : undefined}
					{href}>{label}</a
				>{/each}{#if association.instagram}<a
					href={association.instagram}
					aria-label={'Instagram ' + association.name}><SocialIcon network="instagram" /></a
				>{/if}{#if association.facebook}<a
					href={association.facebook}
					aria-label={'Facebook ' + association.name}><SocialIcon network="facebook" /></a
				>{/if}{#if association.features.membership}<a class="button small menu-join" href="/aderir"
					>Torna-te sócio <ArrowUpRight size={16} /></a
				>{/if}
		</nav>
	</header>{/if}
<main id="main">
	{#key page.url.pathname + page.url.search}{@render children()}{/key}
</main>
{#if !page.url.pathname.startsWith('/admin')}<footer id="footer-nav">
		<div class="footer-top">
			<div>
				<Brand />
				<p class="footer-tagline">
					{#each association.badge as line, i}{#if i}<br />{/if}{line}{/each}
				</p>
			</div>
			<div>
				<h2>Sobre Nós</h2>
				{#each aboutLinks as [label, href]}<a
						{href}
						aria-current={isCurrent(href) ? 'page' : undefined}>{label}</a
					>{/each}
			</div>
			<div>
				<h2>Faz Parte</h2>
				{#each joinLinks as [label, href]}<a
						{href}
						aria-current={isCurrent(href) ? 'page' : undefined}>{label}</a
					>{/each}
			</div>
			<div>
				<h2>Estamos por perto.</h2>
				{#if data.email.trim()}<a href={'mailto:' + data.email}>{data.email}</a
					>{/if}{#if (data.contacts?.businessPhone ?? association.phone).trim()}<a
						href={'tel:' + (data.contacts?.businessPhone ?? association.phone).replace(/\s/g, '')}
						>{data.contacts?.businessPhone ?? association.phone}</a
					><small>Chamada para a rede móvel nacional</small>{/if}
				<div class="socials">
					{#if association.instagram}<a
							href={association.instagram}
							aria-label={'Instagram ' + association.name}><SocialIcon network="instagram" /></a
						>{/if}{#if association.facebook}<a
							href={association.facebook}
							aria-label={'Facebook ' + association.name}><SocialIcon network="facebook" /></a
						>{/if}
				</div>
			</div>
		</div>
		<div class="footer-bottom">
			<span>© {new Date().getFullYear()} {association.name} · Feito para a vida de bairro.</span><a
				href="/privacidade">Privacidade</a
			><span
				>{association.location}{#if association.siteCredit.name}&nbsp;· Site por {#if association.siteCredit.url}<a
							href={association.siteCredit.url}
							rel="author">{association.siteCredit.name}</a
						>{:else}{association.siteCredit.name}{/if}{/if}{#if association.sourceCode}&nbsp;· <a
						href={association.sourceCode}>Código aberto</a
					>{/if}</span
			>
		</div>
	</footer>{/if}
