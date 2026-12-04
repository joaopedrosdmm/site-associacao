// One-off, curated import of the association's own social posts as published news and activities.
// Dry-run by default; --apply and --restore need --database matching DATABASE_URL.
import 'dotenv/config';
import { createHash } from 'node:crypto';
import { open, readFile, realpath, stat, writeFile, type FileHandle } from 'node:fs/promises';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { and, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import { fileTypeFromBuffer } from 'file-type';
import sharp from 'sharp';
import { db, pool, withMaintenanceLock } from '../src/lib/server/db';
import { audit, contents, uploads } from '../src/lib/server/schema';
import { storageDir, storeFile } from '../src/lib/server/storage';
import {
	buildContent,
	checkManifestRules,
	evidenceOf,
	parseManifest,
	publishedAtOf,
	resolveInside,
	type ManifestItem
} from './import-posts-manifest';

const ACTOR = 'script:import-posts';
const repoRoot = resolve(fileURLToPath(new URL('..', import.meta.url)));

type Log = (line: string) => void;
type LoadedImage = { name: string; bytes: Buffer };
type RecoveryItem = {
	id: string;
	slug: string;
	inserted: unknown;
	uploads: { id: string; key: string }[];
};

/** True when both paths name the same existing file (same device and inode). */
async function sameFile(a: string, b: string) {
	try {
		const [first, second] = await Promise.all([stat(a), stat(b)]);
		return first.dev === second.dev && first.ino === second.ino;
	} catch {
		return false;
	}
}

/** storeFile raises SvelteKit HttpErrors, whose text lives in body.message. */
function messageOf(e: unknown) {
	const failure = e as { message?: string; body?: { message?: string } };
	return failure.body?.message ?? failure.message ?? String(e);
}

/** Compares real locations, so a symlink cannot place private files inside the repository. */
async function outsideRepo(path: string, what: string, exists = true) {
	const target = resolve(path);
	const real = exists
		? await realpath(target)
		: join(await realpath(dirname(target)), basename(target));
	const root = await realpath(repoRoot);
	if (real === root || real.startsWith(root + sep))
		throw new Error(`${what} tem de ficar fora do repositório: ${relative(root, real)}`);
	return target;
}

function databaseName() {
	const url = process.env.DATABASE_URL;
	if (!url) throw new Error('DATABASE_URL não está definido.');
	return decodeURIComponent(new URL(url).pathname.slice(1));
}

function databaseLabel() {
	const name = databaseName(); // clear message when DATABASE_URL is missing
	const url = new URL(process.env.DATABASE_URL!);
	return `${url.hostname}:${url.port || '3306'}/${name}`;
}

function requireDatabase(expected?: string) {
	if (!expected || expected !== databaseName())
		throw new Error(
			`--database tem de coincidir com a base de DATABASE_URL (${databaseName()}). Nada foi alterado.`
		);
}

/** Mirrors storeFile's choice of backend so the operator sees where images will go. */
function storageTarget() {
	const dir = storageDir();
	if (dir) return { local: true, label: 'disco local ' + resolve(dir) };
	if (process.env.S3_BUCKET) return { local: false, label: 'S3 ' + process.env.S3_BUCKET };
	return null;
}

function requireStorage() {
	const target = storageTarget();
	if (!target)
		throw new Error(
			'Armazenamento não configurado (STORAGE_DIR, LOCAL_STORAGE_DIR ou S3_*). Nada foi alterado.'
		);
	const host = new URL(process.env.DATABASE_URL!).hostname;
	// Rows in a remote database must never point at files kept on this machine.
	if (
		target.local &&
		(process.env.S3_BUCKET || !['localhost', '127.0.0.1', '[::1]'].includes(host))
	)
		throw new Error(
			'O armazenamento seria local, mas a base é remota ou S3_BUCKET está definido. Prepara os dados numa base local e envia a pasta de ficheiros com a base. Nada foi alterado.'
		);
}

/** Key-order-independent JSON, so stored and expected content compare by value. */
function canonical(value: unknown): string {
	if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
	if (value && typeof value === 'object')
		return (
			'{' +
			Object.keys(value)
				.sort()
				.map(
					(key) => JSON.stringify(key) + ':' + canonical((value as Record<string, unknown>)[key])
				)
				.join(',') +
			'}'
		);
	return JSON.stringify(value);
}

/** Same decoding limits as storeFile, so the dry-run catches images that apply would reject. */
async function decodes(bytes: Buffer) {
	try {
		await sharp(bytes, { limitInputPixels: 25000000 }).rotate().resize({ width: 16 }).toBuffer();
		return true;
	} catch {
		return false;
	}
}

async function loadManifest(manifestPath: string) {
	const path = await outsideRepo(manifestPath, 'O manifesto');
	// Images resolve against the manifest's real folder, never a symlink's location.
	const baseDir = dirname(await realpath(path));
	const manifest = parseManifest(JSON.parse(await readFile(path, 'utf8')));
	const errors = checkManifestRules(manifest);
	const images = new Map<ManifestItem, LoadedImage[]>();
	for (const item of manifest.items) {
		const loaded: LoadedImage[] = [];
		for (const image of item.images) {
			try {
				// Resolve symlinks too: the real file must still be inside the manifest folder.
				const real = await realpath(resolveInside(baseDir, image.file));
				const bytes = await readFile(resolveInside(baseDir, relative(baseDir, real)));
				const type = await fileTypeFromBuffer(bytes);
				if (createHash('sha256').update(bytes).digest('hex') !== image.sha256)
					errors.push(`${item.id}: ${image.file}: sha256 não confere`);
				else if (!bytes.length || bytes.length > 8 * 1024 * 1024)
					errors.push(`${item.id}: ${image.file}: tamanho fora de 1 byte a 8 MB`);
				else if (!type || !['image/jpeg', 'image/png', 'image/webp'].includes(type.mime))
					errors.push(`${item.id}: ${image.file}: use JPEG, PNG ou WebP`);
				else if (!(await decodes(bytes)))
					errors.push(`${item.id}: ${image.file}: imagem danificada ou acima de 25 MP`);
				else loaded.push({ name: image.file, bytes });
			} catch (e) {
				errors.push(`${item.id}: ${messageOf(e)}`);
			}
		}
		images.set(item, loaded);
	}
	if (errors.length) throw new Error('Manifesto inválido:\n- ' + errors.join('\n- '));
	return { manifest, images };
}

/** Splits items into new and existing; a slug owned by another id aborts the whole run. */
async function plan(executor: Pick<typeof db, 'select'>, items: ManifestItem[], lock = false) {
	const query = executor
		.select({ id: contents.id, slug: contents.slug })
		.from(contents)
		.where(
			or(
				inArray(
					contents.id,
					items.map((item) => item.id)
				),
				inArray(
					contents.slug,
					items.map((item) => item.slug)
				)
			)
		);
	const rows = lock ? await query.for('update') : await query;
	const existing = new Set(rows.map((row) => row.id));
	const clashes = items.filter((item) =>
		rows.some((row) => row.slug === item.slug && row.id !== item.id)
	);
	if (clashes.length)
		throw new Error(
			'Slug já usado por outro conteúdo: ' +
				clashes.map((item) => item.slug).join(', ') +
				'. Nada foi alterado.'
		);
	return {
		toInsert: items.filter((item) => !existing.has(item.id)),
		existing: items.filter((item) => existing.has(item.id)).map((item) => item.id)
	};
}

export async function importPosts(options: {
	manifestPath: string;
	apply?: string;
	evidencePath?: string;
	database?: string;
	log?: Log;
}) {
	const log = options.log ?? console.log;
	const { manifest, images } = await loadManifest(options.manifestPath);
	log(`Base de dados: ${databaseLabel()}`);
	log(`Armazenamento: ${storageTarget()?.label ?? 'não configurado'}`);
	// Every apply guard, including creating the new recovery file, runs before anything is written.
	let recovery: FileHandle | undefined;
	if (options.apply) {
		requireDatabase(options.database);
		requireStorage();
		const recoveryPath = await outsideRepo(options.apply, 'O ficheiro de recuperação', false);
		recovery = await open(recoveryPath, 'wx', 0o600);
	}
	if (options.evidencePath) {
		const evidencePath = resolve(options.evidencePath);
		try {
			// Never overwrite the private manifest or the recovery file with the public evidence.
			// Compare file identity, so symlinks, hardlinks and path aliases are caught too.
			if (
				(await sameFile(evidencePath, options.manifestPath)) ||
				(options.apply && (await sameFile(evidencePath, options.apply)))
			)
				throw new Error(
					'--evidence tem de ser um ficheiro diferente do manifesto e da recuperação.'
				);
			await writeFile(evidencePath, JSON.stringify(evidenceOf(manifest), null, '\t') + '\n');
		} catch (e) {
			// Leave a readable record instead of an empty recovery file; nothing was written yet.
			try {
				await recovery?.writeFile(
					JSON.stringify({
						database: databaseName(),
						server: databaseLabel(),
						storage: storageTarget()?.label,
						failed: true,
						error: messageOf(e),
						orphanKeys: []
					}) + '\n'
				);
			} finally {
				await recovery?.close();
			}
			throw e;
		}
		log(`Prova de proveniência escrita em ${options.evidencePath}`);
	}
	if (!recovery) {
		const { toInsert, existing } = await plan(db, manifest.items);
		for (const item of toInsert) log(`inserir  ${item.id} → /publicacoes/${item.slug}`);
		for (const id of existing) log(`existe   ${id}`);
		log(`Ensaio: ${toInsert.length} a inserir, ${existing.length} existentes. Nada foi alterado.`);
		return { dryRun: true, inserted: [] as string[], existing };
	}
	const stored: { id: string; key: string }[] = [];
	let committed: { items: RecoveryItem[]; existing: string[] } | null = null;
	try {
		const result = await withMaintenanceLock(async (tx) => {
			const { toInsert, existing } = await plan(tx, manifest.items, true);
			const items: RecoveryItem[] = [];
			for (const item of toInsert) {
				const files: { id: string; key: string }[] = [];
				for (const image of images.get(item)!) {
					const saved = await storeFile(
						new File([new Uint8Array(image.bytes)], image.name),
						'image'
					);
					stored.push({ id: saved.id, key: saved.key });
					files.push({ id: saved.id, key: saved.key });
					await tx.insert(uploads).values({ ...saved, kind: 'image' });
				}
				const content = buildContent(
					item,
					files.map((file) => file.id)
				);
				await tx.insert(contents).values({
					id: item.id,
					slug: item.slug,
					kind: item.kind,
					publishedKind: item.kind,
					draft: content,
					published: content,
					status: 'published',
					publishedAt: publishedAtOf(item)
				});
				await tx.insert(audit).values({
					id: crypto.randomUUID(),
					actor: ACTOR,
					action: 'content:import',
					target: item.id
				});
				items.push({ id: item.id, slug: item.slug, inserted: content, uploads: files });
			}
			return { items, existing };
		});
		committed = result;
		await recovery.writeFile(
			JSON.stringify(
				{
					database: databaseName(),
					server: databaseLabel(),
					committedAt: new Date().toISOString(),
					items: result.items
				},
				null,
				'\t'
			) + '\n'
		);
		for (const item of result.items) log(`inserido ${item.id} → /publicacoes/${item.slug}`);
		log(`${result.items.length} inseridos, ${result.existing.length} existentes.`);
		return {
			dryRun: false,
			inserted: result.items.map((item) => item.id),
			existing: result.existing
		};
	} catch (e) {
		// After commit the stored files belong to published content: never list them as orphans.
		// Ids and keys (no post text) are reported so the batch can still be undone by hand.
		if (committed)
			throw new Error(
				`Importação concluída, mas o ficheiro de recuperação não foi escrito: ${messageOf(e)}\n` +
					`Conteúdos inseridos: ${committed.items.map((item) => item.id).join(', ') || 'nenhum'}\n` +
					`Ficheiros guardados: ${committed.items.flatMap((item) => item.uploads.map((file) => file.key)).join(', ') || 'nenhum'}`,
				{ cause: e }
			);
		const orphanKeys = stored.map((f) => f.key);
		try {
			await recovery.writeFile(
				JSON.stringify(
					{
						database: databaseName(),
						server: databaseLabel(),
						storage: storageTarget()?.label,
						failed: true,
						error: messageOf(e),
						orphanKeys
					},
					null,
					'\t'
				) + '\n'
			);
		} catch (writeError) {
			// Never lose the only list of files to remove by hand.
			throw new Error(
				`Nada foi publicado (${messageOf(e)}), mas o registo da falha não foi escrito: ${messageOf(writeError)}\n` +
					`Ficheiros órfãos a remover: ${orphanKeys.join(', ') || 'nenhum'}`,
				{ cause: writeError }
			);
		}
		log(
			`Nada foi publicado. Ficheiros órfãos a remover do armazenamento registados em ${options.apply}.`
		);
		throw e;
	} finally {
		await recovery.close();
	}
}

/** Removes an imported batch only while nobody has edited it since the import. */
export async function restorePosts(options: {
	recoveryPath: string;
	database?: string;
	log?: Log;
}) {
	const log = options.log ?? console.log;
	requireDatabase(options.database);
	const recovery = JSON.parse(await readFile(resolve(options.recoveryPath), 'utf8')) as {
		database: string;
		server?: string;
		failed?: boolean;
		items?: RecoveryItem[];
	};
	if (recovery.failed || !recovery.items)
		throw new Error('Este ficheiro não regista uma importação concluída.');
	// Same name on another server (e.g. dev "associacao" vs production) must not match.
	if (recovery.database !== databaseName() || recovery.server !== databaseLabel())
		throw new Error(
			`Este ficheiro pertence à base ${recovery.server ?? recovery.database}. Nada foi alterado.`
		);
	const ids = recovery.items.map((item) => item.id);
	// Only imported items can be removed, even from a hand-edited recovery file.
	if (ids.some((id) => !/^social-[a-z0-9-]{3,60}$/.test(id)))
		throw new Error(
			'O ficheiro de recuperação contém ids que não são importados. Nada foi alterado.'
		);
	const result = await withMaintenanceLock(async (tx) => {
		const rows = await tx.select().from(contents).where(inArray(contents.id, ids)).for('update');
		if (!rows.length) return { removed: [] as string[], keys: [] as string[] };
		const edited = recovery.items!.filter((item) => {
			const row = rows.find((candidate) => candidate.id === item.id);
			return (
				row &&
				(row.version !== 1 ||
					row.status !== 'published' ||
					canonical(row.draft) !== canonical(item.inserted) ||
					canonical(row.published) !== canonical(item.inserted))
			);
		});
		if (edited.length)
			throw new Error(
				'Conteúdos editados depois da importação: ' +
					edited.map((item) => item.id).join(', ') +
					'. Use "Retirar publicação" no painel. Nada foi alterado.'
			);
		const removed = rows.map((row) => row.id);
		await tx.delete(contents).where(inArray(contents.id, removed));
		const removable: string[] = [];
		// Only images the removed rows themselves used; never files linked to applications.
		const usedByRemoved = new Set(
			rows.flatMap((row) => [...(row.draft.images ?? []), ...(row.published?.images ?? [])])
		);
		const files = recovery
			.items!.filter((item) => removed.includes(item.id))
			.flatMap((item) => item.uploads)
			.filter((file) => usedByRemoved.has(file.id));
		for (const file of files) {
			const [used] = await tx
				.select({ id: contents.id })
				.from(contents)
				.where(
					or(
						sql`cast(${contents.draft} as char) like ${'%' + file.id + '%'}`,
						sql`cast(${contents.published} as char) like ${'%' + file.id + '%'}`
					)
				)
				.limit(1);
			if (used) continue;
			const orphan = and(
				eq(uploads.id, file.id),
				eq(uploads.key, file.key),
				eq(uploads.kind, 'image'),
				isNull(uploads.applicationId)
			);
			const deleted = await tx.select({ key: uploads.key }).from(uploads).where(orphan);
			await tx.delete(uploads).where(orphan);
			removable.push(...deleted.map((row) => row.key));
		}
		await tx.insert(audit).values({
			id: crypto.randomUUID(),
			actor: ACTOR,
			action: 'content:import-restore',
			target: removed.join(',').slice(0, 1000)
		});
		return { removed, keys: removable };
	});
	const keys = result.keys;
	log(`${result.removed.length} conteúdos removidos.`);
	if (keys.length)
		log(
			'Ficheiros a remover manualmente do armazenamento:\n' +
				keys.map((key) => '  ' + key).join('\n')
		);
	return { removed: result.removed, orphanKeys: keys };
}

export function argument(args: string[], name: string) {
	const index = args.indexOf(name);
	if (index < 0) return undefined;
	const value = args[index + 1];
	if (!value || value.startsWith('--')) throw new Error(`${name} precisa de um valor.`);
	return value;
}

async function main(args: string[]) {
	const manifestPath = argument(args, '--manifest');
	const restore = argument(args, '--restore');
	const database = argument(args, '--database');
	if (restore) return restorePosts({ recoveryPath: restore, database });
	if (!manifestPath)
		throw new Error(
			'Uso: --manifest <ficheiro> [--evidence <ficheiro>] [--apply <recuperação> --database <base>] | --restore <recuperação> --database <base>'
		);
	return importPosts({
		manifestPath,
		apply: argument(args, '--apply'),
		evidencePath: argument(args, '--evidence'),
		database
	});
}

/** Real paths on both sides, so a symlinked invocation path (e.g. /var vs /private/var) still runs. */
export function isEntry(moduleUrl: string, invokedPath?: string) {
	try {
		return realpathSync(fileURLToPath(moduleUrl)) === realpathSync(resolve(invokedPath ?? ''));
	} catch {
		return false;
	}
}

if (isEntry(import.meta.url, process.argv[1])) {
	try {
		await main(process.argv.slice(2));
	} catch (e) {
		console.error(messageOf(e));
		process.exitCode = 1;
	} finally {
		await pool.end();
	}
}
