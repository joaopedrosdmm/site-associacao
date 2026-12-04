import { association } from '#lib/association.ts';
import { publicContents } from '#lib/server/content.ts';
export async function load() {
	const contacts =
		(await publicContents()).find((c) => c.kind === 'page' && c.slug === 'contactos')?.content ??
		null;
	// The e-mail published in the panel wins; association.ts is the fallback for every page.
	return { contacts, email: contacts?.businessEmail ?? association.email };
}
