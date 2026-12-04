// Pure rules for the one-off social-post import: no database, storage or filesystem writes.
import { isAbsolute, relative, resolve } from 'node:path';
import { z } from 'zod';
import { contentSchema, validDate, validateKind, type Content } from '../src/lib/validation';

const isoWithOffset = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;
const sourceSchema = z
	.object({
		network: z.enum(['facebook', 'instagram']),
		postedAt: z.string().regex(isoWithOffset),
		url: z.url()
	})
	.strict()
	.refine((source) => new RegExp(`^https://(www\\.)?${source.network}\\.com/`).test(source.url), {
		message: 'A ligação tem de ser https e da mesma rede (facebook.com ou instagram.com).'
	});
const imageSchema = z
	.object({
		file: z.string().min(1).max(300),
		sha256: z.string().regex(/^[a-f0-9]{64}$/),
		role: z.enum(['poster', 'photo']),
		credit: z.string().trim().min(1).max(100),
		// Third-party material has no accepted basis and is therefore refused.
		rightsBasis: z.enum(['associacao-own', 'author-authorization']),
		identifiablePeople: z.boolean(),
		peopleAuthorization: z.string().trim().max(300),
		approved: z.literal(true)
	})
	.strict();
const contentKeys = z
	.object({
		title: z.unknown(),
		summary: z.unknown(),
		blocks: z.unknown(),
		author: z.unknown().optional(),
		starts: z.unknown().optional(),
		ends: z.unknown().optional(),
		time: z.unknown().optional(),
		location: z.unknown().optional()
	})
	.strict();
const itemSchema = z
	.object({
		id: z.string().regex(/^social-[a-z0-9-]{3,60}$/),
		slug: z
			.string()
			.max(100)
			.regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
		kind: z.enum(['news', 'activity']),
		sources: z.array(sourceSchema).min(1),
		content: contentKeys,
		posterTranscribed: z.boolean(),
		images: z.array(imageSchema).max(6)
	})
	.strict();
export const manifestSchema = z
	.object({
		version: z.literal(1),
		approvedBy: z.string().trim().min(1).max(100),
		approvedAt: z.string().refine(validDate, { message: 'Data de aprovação inválida.' }),
		items: z.array(itemSchema).min(1).max(200)
	})
	.strict();
export type Manifest = z.infer<typeof manifestSchema>;
export type ManifestItem = Manifest['items'][number];

export function parseManifest(json: unknown) {
	return manifestSchema.parse(json);
}

/** Resolves a manifest-relative file and refuses anything outside the manifest folder. */
export function resolveInside(baseDir: string, file: string) {
	const root = resolve(baseDir);
	const target = resolve(root, file);
	const rel = relative(root, target);
	if (isAbsolute(file) || !rel || rel.startsWith('..') || isAbsolute(rel))
		throw new Error(`Ficheiro fora da pasta do manifesto: ${file}`);
	return target;
}

export function publishedAtOf(item: ManifestItem) {
	return new Date(Math.min(...item.sources.map((source) => Date.parse(source.postedAt))));
}

/** Final published content: manifest text, stored image ids and a credit line for the images. */
export function buildContent(item: ManifestItem, imageIds: string[]): Content {
	const credits = [...new Set(item.images.map((image) => image.credit))];
	const blocks = [
		...(item.content.blocks as Content['blocks']),
		...(credits.length
			? [{ type: 'paragraph' as const, text: 'Imagens: ' + credits.join(', ') }]
			: [])
	];
	return contentSchema.parse({ ...item.content, blocks, images: imageIds });
}

/** Rules beyond the schema; returns every problem so curation can fix them in one pass. */
export function checkManifestRules(manifest: Manifest, now = new Date()) {
	const errors: string[] = [];
	const ids = new Set<string>();
	const slugs = new Set<string>();
	for (const item of manifest.items) {
		const at = (message: string) => errors.push(`${item.id}: ${message}`);
		if (ids.has(item.id)) at('id repetido');
		if (slugs.has(item.slug)) at(`slug repetido (${item.slug})`);
		ids.add(item.id);
		slugs.add(item.slug);
		for (const source of item.sources)
			if (
				!validDate(source.postedAt.slice(0, 10)) ||
				Number.isNaN(Date.parse(source.postedAt)) ||
				Date.parse(source.postedAt) > now.getTime()
			)
				at(`data de publicação inválida ou futura (${source.postedAt})`);
		if (item.images.some((image) => image.role === 'poster') && !item.posterTranscribed)
			at('cartaz sem transcrição do texto');
		for (const image of item.images)
			if (image.identifiablePeople && !image.peopleAuthorization)
				at(`${image.file}: pessoas identificáveis sem autorização registada`);
		try {
			validateKind(
				item.kind,
				buildContent(
					item,
					item.images.map(() => crypto.randomUUID())
				)
			);
		} catch (e) {
			const issues = (e as { issues?: { path: PropertyKey[]; message: string }[] }).issues;
			at(
				issues
					? issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; ')
					: (e as Error).message
			);
		}
	}
	return errors;
}

/**
 * Public provenance record: sources, hashes and rights only. Free-text fields (approver, credit,
 * post text, file names) stay in the private manifest, since they could name a private person.
 */
export function evidenceOf(manifest: Manifest) {
	return {
		version: 1,
		approvedAt: manifest.approvedAt,
		items: manifest.items.map((item) => ({
			id: item.id,
			slug: item.slug,
			kind: item.kind,
			publishedAt: publishedAtOf(item).toISOString(),
			sources: item.sources.map(({ network, postedAt, url }) => ({ network, postedAt, url })),
			images: item.images.map((image) => ({
				sha256: image.sha256,
				role: image.role,
				rightsBasis: image.rightsBasis,
				identifiablePeople: image.identifiablePeople,
				authorizationRecorded: !!image.peopleAuthorization
			}))
		}))
	};
}
