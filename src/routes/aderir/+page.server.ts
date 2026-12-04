import { error } from '@sveltejs/kit';
import { association } from '#lib/association.ts';
export function load() {
	if (!association.features.membership) error(404);
}
