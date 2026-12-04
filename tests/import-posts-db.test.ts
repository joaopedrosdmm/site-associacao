import { beforeAll, afterAll, describe, it, expect, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import {
	mkdtemp,
	mkdir,
	open,
	readdir,
	readFile,
	stat,
	symlink,
	writeFile,
	rm
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import { and, eq, inArray, like, or, sql } from 'drizzle-orm';
import { db, pool, MAINTENANCE_LOCK } from '../src/lib/server/db';
import {
	administrators,
	applications,
	audit,
	contents,
	uploads,
	user
} from '../src/lib/server/schema';
import { application } from './fixtures';
import { publicContents } from '../src/lib/server/content';
import { storeFile } from '../src/lib/server/storage';
import { saveContent, withdrawContent } from '../src/lib/server/workflows';
import { GET as media } from '../src/routes/media/[id]/+server';
import { argument, importPosts, isEntry, restorePosts } from '../scripts/import-posts';
import { pathToFileURL } from 'node:url';

// Real storage by default; individual tests make one call fail to exercise rollback.
vi.mock('../src/lib/server/storage', async (importOriginal) => {
	const actual = await importOriginal<typeof import('../src/lib/server/storage')>();
	return { ...actual, storeFile: vi.fn(actual.storeFile) };
});
// Real files by default; one test makes the recovery write fail after the commit.
vi.mock('node:fs/promises', async (importOriginal) => {
	const actual = await importOriginal<typeof import('node:fs/promises')>();
	return { ...actual, open: vi.fn(actual.open) };
});

const prefix = 'social-it-' + crypto.randomUUID().slice(0, 8);
const adminId = prefix + '-admin';
const repoRoot = resolve('.');
const quiet = () => {};
let guarded = false,
	dir = '',
	storage = '',
	manifestPath = '',
	applied = '',
	poster: Record<string, unknown>,
	items: Record<string, unknown>[] = [],
	admin: App.Locals,
	recoveries = 0;
const recovery = () => join(dir, `recovery-${++recoveries}.json`);
const count = async (table: typeof contents | typeof uploads) =>
	Number((await db.select({ n: sql<number>`count(*)` }).from(table))[0].n);
const storedFiles = async () => (await readdir(join(storage, 'image')).catch(() => [])).length;
const ours = () =>
	db
		.select()
		.from(contents)
		.where(inArray(contents.id, [prefix + '-noticia', prefix + '-atividade']));
const source = (network: string, postedAt: string) => ({
	network,
	postedAt,
	url: `https://www.${network}.com/associacao.exemplo`
});

async function writeManifest(path: string, list: unknown[]) {
	await writeFile(
		path,
		JSON.stringify({ version: 1, approvedBy: 'Direção', approvedAt: '2026-11-19', items: list })
	);
}

beforeAll(async () => {
	if (!process.env.DATABASE_URL?.endsWith('/associacao_e2e')) throw Error('Use isolated associacao_e2e');
	guarded = true;
	dir = await mkdtemp(join(tmpdir(), 'associacao-import-'));
	storage = join(dir, 'storage');
	process.env.LOCAL_STORAGE_DIR = storage;
	await mkdir(join(dir, 'images'));
	const png = await sharp({
		create: { width: 40, height: 30, channels: 3, background: '#eab684' }
	})
		.png()
		.toBuffer();
	await writeFile(join(dir, 'images', 'cartaz.png'), png);
	poster = {
		file: 'images/cartaz.png',
		sha256: createHash('sha256').update(png).digest('hex'),
		role: 'poster',
		credit: 'Associação Exemplo',
		rightsBasis: 'associacao-own',
		identifiablePeople: false,
		peopleAuthorization: '',
		approved: true
	};
	items = [
		{
			id: prefix + '-noticia',
			slug: prefix + '-noticia',
			kind: 'news',
			sources: [source('facebook', '2026-06-24T11:22:00+01:00')],
			content: {
				title: 'Notícia importada',
				summary: 'Resumo da notícia importada.',
				blocks: [{ type: 'paragraph', text: 'Texto.' }],
				author: 'Associação Exemplo'
			},
			posterTranscribed: true,
			images: [poster]
		},
		{
			id: prefix + '-atividade',
			slug: prefix + '-atividade',
			kind: 'activity',
			sources: [
				source('facebook', '2026-09-15T20:50:00+01:00'),
				source('instagram', '2026-09-13T12:26:00+01:00')
			],
			content: {
				title: 'Atividade importada',
				summary: 'Resumo da atividade importada.',
				blocks: [{ type: 'paragraph', text: 'Texto.' }],
				starts: '2026-09-15',
				location: 'Bairro Exemplo'
			},
			posterTranscribed: false,
			images: []
		}
	];
	manifestPath = join(dir, 'manifest.json');
	await writeManifest(manifestPath, items);
	await db.insert(user).values({
		id: adminId,
		name: 'Import admin',
		email: adminId + '@example.test',
		emailVerified: true
	});
	const [u] = await db.select().from(user).where(eq(user.id, adminId));
	await db.insert(administrators).values({ userId: u.id, enabled: true });
	const [a] = await db.select().from(administrators).where(eq(administrators.userId, u.id));
	admin = { user: u, administrator: a, adminVerified: true, session: null } as App.Locals;
});

afterAll(async () => {
	// Never touch a database the guard refused.
	if (guarded) {
		const mine = or(like(contents.id, prefix + '%'), eq(contents.ownerId, adminId));
		const rows = await db.select().from(contents).where(mine);
		const imageIds = rows.flatMap((row) => [
			...(row.draft.images ?? []),
			...(row.published?.images ?? [])
		]);
		await db.delete(contents).where(mine);
		if (imageIds.length) await db.delete(uploads).where(inArray(uploads.id, imageIds));
		await db
			.delete(audit)
			.where(or(like(audit.target, '%' + prefix + '%'), eq(audit.actor, adminId)));
		await db.delete(user).where(eq(user.id, adminId));
	}
	await pool.end();
	if (dir) await rm(dir, { recursive: true, force: true });
	delete process.env.LOCAL_STORAGE_DIR;
});

describe('importação de publicações das redes sociais', () => {
	it('o ensaio não escreve nada', async () => {
		const before = [await count(contents), await count(uploads), await storedFiles()];
		const lines: string[] = [];
		const result = await importPosts({ manifestPath, log: (line) => lines.push(line) });
		expect(result).toMatchObject({ dryRun: true, existing: [] });
		expect([await count(contents), await count(uploads), await storedFiles()]).toEqual(before);
		expect(lines.join('\n')).toMatch(/Base de dados: .*\/associacao_e2e/);
		expect(lines.join('\n')).toContain('Armazenamento: disco local ' + storage);
	});

	it('recusa aplicar com o nome de base errado, sem criar recuperação', async () => {
		const path = recovery();
		const evidencePath = join(dir, 'evidence-refused.json');
		await expect(
			importPosts({ manifestPath, apply: path, database: 'associacao', evidencePath, log: quiet })
		).rejects.toThrow('--database');
		expect(existsSync(path)).toBe(false);
		expect(existsSync(evidencePath)).toBe(false);
		expect(await ours()).toHaveLength(0);
	});

	it('o ensaio só grava a prova pedida e lê imagens da pasta real de um manifesto ligado', async () => {
		const elsewhere = await mkdtemp(join(tmpdir(), 'associacao-link-'));
		try {
			await symlink(manifestPath, join(elsewhere, 'manifest.json'));
			const evidencePath = join(dir, 'evidence-dry.json');
			await importPosts({
				manifestPath: join(elsewhere, 'manifest.json'),
				evidencePath,
				log: quiet
			});
			const evidence = JSON.parse(await readFile(evidencePath, 'utf8'));
			expect(evidence.items.map((item: { id: string }) => item.id)).toEqual(
				items.map((item) => item.id)
			);
			expect(await ours()).toHaveLength(0);
		} finally {
			await rm(elsewhere, { recursive: true, force: true });
		}
	});

	it('recusa manifesto ou recuperação dentro do repositório, mesmo por symlink', async () => {
		await expect(
			importPosts({ manifestPath: join(repoRoot, 'package.json'), log: quiet })
		).rejects.toThrow('fora do repositório');
		await symlink(join(repoRoot, 'package.json'), join(dir, 'manifest-link.json'));
		await expect(
			importPosts({ manifestPath: join(dir, 'manifest-link.json'), log: quiet })
		).rejects.toThrow('fora do repositório');
		await symlink(repoRoot, join(dir, 'repo-link'));
		const inside = join(dir, 'repo-link', `recovery-${prefix}.json`);
		await expect(
			importPosts({ manifestPath, apply: inside, database: 'associacao_e2e', log: quiet })
		).rejects.toThrow('fora do repositório');
		expect(existsSync(join(repoRoot, `recovery-${prefix}.json`))).toBe(false);
	});

	it('recusa armazenamento ausente ou local com base remota', async () => {
		const path = recovery();
		const evidencePath = join(dir, 'evidence-storage.json');
		const url = process.env.DATABASE_URL!;
		try {
			delete process.env.LOCAL_STORAGE_DIR;
			await expect(
				importPosts({ manifestPath, apply: path, database: 'associacao_e2e', evidencePath, log: quiet })
			).rejects.toThrow('Armazenamento não configurado');
			expect(existsSync(evidencePath)).toBe(false);
			process.env.LOCAL_STORAGE_DIR = storage;
			process.env.DATABASE_URL = 'mysql://db.example.org:3306/associacao_e2e';
			await expect(
				importPosts({ manifestPath, apply: path, database: 'associacao_e2e', log: quiet })
			).rejects.toThrow('base é remota');
			process.env.DATABASE_URL = url;
			process.env.S3_BUCKET = 'bucket-de-teste';
			await expect(
				importPosts({ manifestPath, apply: path, database: 'associacao_e2e', log: quiet })
			).rejects.toThrow('S3_BUCKET');
		} finally {
			process.env.LOCAL_STORAGE_DIR = storage;
			process.env.DATABASE_URL = url;
			delete process.env.S3_BUCKET;
		}
		expect(existsSync(path)).toBe(false);
	});

	it('recusa imagens adulteradas ou que saem da pasta por symlink', async () => {
		const tampered = join(dir, 'tampered.json');
		await writeManifest(tampered, [
			{ ...items[0], images: [{ ...poster, sha256: 'b'.repeat(64) }] }
		]);
		await expect(importPosts({ manifestPath: tampered, log: quiet })).rejects.toThrow(
			'sha256 não confere'
		);
		const outside = await mkdtemp(join(tmpdir(), 'associacao-outside-'));
		try {
			await writeFile(join(outside, 'fora.png'), await readFile(join(dir, 'images', 'cartaz.png')));
			await symlink(join(outside, 'fora.png'), join(dir, 'images', 'link.png'));
			const escaping = join(dir, 'escaping.json');
			await writeManifest(escaping, [
				{ ...items[0], images: [{ ...poster, file: 'images/link.png' }] }
			]);
			await expect(importPosts({ manifestPath: escaping, log: quiet })).rejects.toThrow(
				'fora da pasta'
			);
		} finally {
			await rm(outside, { recursive: true, force: true });
		}
	});

	it('recusa ficheiros que não são imagem ou excedem 8 MB', async () => {
		const check = async (name: string, bytes: Buffer, message: string) => {
			await writeFile(join(dir, 'images', name), bytes);
			const path = join(dir, name + '.json');
			const sha256 = createHash('sha256').update(bytes).digest('hex');
			await writeManifest(path, [
				{ ...items[0], images: [{ ...poster, file: 'images/' + name, sha256 }] }
			]);
			await expect(importPosts({ manifestPath: path, log: quiet })).rejects.toThrow(message);
		};
		await check('texto.png', Buffer.from('não é uma imagem'), 'use JPEG, PNG ou WebP');
		await check('grande.png', Buffer.alloc(8 * 1024 * 1024 + 1, 1), 'tamanho fora');
		const huge = await sharp({
			create: { width: 5001, height: 5001, channels: 3, background: '#ffffff' }
		})
			.png()
			.toBuffer();
		await check('enorme.png', huge, 'acima de 25 MP');
	});

	it('depois do commit, uma falha a escrever a recuperação não marca ficheiros como órfãos', async () => {
		const committed = join(dir, 'committed.json');
		await writeManifest(committed, [
			{ ...items[0], id: prefix + '-pos-commit', slug: prefix + '-pos-commit' }
		]);
		const realOpen = vi.mocked(open).getMockImplementation()!;
		vi.mocked(open).mockImplementationOnce((async (...args: Parameters<typeof open>) => {
			const handle = await realOpen(...args);
			return {
				writeFile: async () => {
					throw new Error('disco cheio');
				},
				close: () => handle.close()
			};
		}) as never);
		const path = recovery();
		const failure = importPosts({
			manifestPath: committed,
			apply: path,
			database: 'associacao_e2e',
			log: quiet
		});
		await expect(failure).rejects.toThrow('Importação concluída');
		await expect(failure).rejects.toThrow(prefix + '-pos-commit');
		await expect(failure).rejects.toThrow(/Ficheiros guardados: image\//);
		const [row] = await db
			.select()
			.from(contents)
			.where(eq(contents.id, prefix + '-pos-commit'));
		expect(row.status).toBe('published');
		expect(await readFile(path, 'utf8')).toBe('');
	});

	it('reverte tudo e regista as chaves órfãs quando a gravação falha a meio', async () => {
		const failing = join(dir, 'failing.json');
		await writeManifest(failing, [
			{ ...items[0], id: prefix + '-falha', slug: prefix + '-falha', images: [poster, poster] }
		]);
		const real = vi.mocked(storeFile).getMockImplementation()!;
		vi.mocked(storeFile)
			.mockImplementationOnce(real)
			.mockRejectedValueOnce(new Error('falha simulada'));
		const before = [await count(contents), await count(uploads)];
		const path = recovery();
		await expect(
			importPosts({ manifestPath: failing, apply: path, database: 'associacao_e2e', log: quiet })
		).rejects.toThrow('falha simulada');
		expect([await count(contents), await count(uploads)]).toEqual(before);
		const record = JSON.parse(await readFile(path, 'utf8'));
		expect(record).toMatchObject({
			failed: true,
			error: 'falha simulada',
			database: 'associacao_e2e',
			server: expect.stringContaining('/associacao_e2e'),
			storage: expect.stringContaining('disco local')
		});
		expect(record.orphanKeys).toHaveLength(1);
		await expect(
			restorePosts({ recoveryPath: path, database: 'associacao_e2e', log: quiet })
		).rejects.toThrow('não regista');
	});

	it('insere publicado com a data original e serve a imagem', async () => {
		applied = recovery();
		const result = await importPosts({
			manifestPath,
			apply: applied,
			database: 'associacao_e2e',
			log: quiet
		});
		expect(result.inserted).toHaveLength(2);
		expect((await stat(applied)).mode & 0o777).toBe(0o600);
		const [news] = await db
			.select()
			.from(contents)
			.where(eq(contents.id, prefix + '-noticia'));
		const [activity] = await db
			.select()
			.from(contents)
			.where(eq(contents.id, prefix + '-atividade'));
		expect(news).toMatchObject({ status: 'published', publishedKind: 'news', version: 1 });
		expect(news.publishedAt?.toISOString()).toBe('2026-06-24T10:22:00.000Z');
		expect(activity.publishedAt?.toISOString()).toBe('2026-09-13T11:26:00.000Z');
		expect(news.published?.blocks.at(-1)?.text).toBe('Imagens: Associação Exemplo');
		const listed = (await publicContents()).map((item) => item.id);
		expect(listed.indexOf(prefix + '-atividade')).toBeLessThan(listed.indexOf(prefix + '-noticia'));
		const imageId = news.published!.images[0];
		const response = await media({
			params: { id: imageId },
			locals: {},
			url: new URL('http://localhost/media/' + imageId)
		} as never);
		expect(response.status).toBe(200);
		expect(response.headers.get('content-type')).toBe('image/webp');
		const saved = JSON.parse(await readFile(applied, 'utf8'));
		expect(saved.items.map((item: { id: string }) => item.id)).toEqual(result.inserted);
		const [entry] = await db
			.select()
			.from(audit)
			.where(eq(audit.target, prefix + '-noticia'));
		expect(entry).toMatchObject({ actor: 'script:import-posts', action: 'content:import' });
	});

	it('repetir não insere nem guarda novos ficheiros', async () => {
		const before = [await count(uploads), await storedFiles()];
		const result = await importPosts({
			manifestPath,
			apply: recovery(),
			database: 'associacao_e2e',
			log: quiet
		});
		expect(result.inserted).toEqual([]);
		expect(result.existing).toHaveLength(2);
		expect([await count(uploads), await storedFiles()]).toEqual(before);
	});

	it('recusa um ficheiro de recuperação que já existe', async () => {
		const path = recovery();
		const evidencePath = join(dir, 'evidence-existing.json');
		await writeFile(path, 'existente');
		await expect(
			importPosts({ manifestPath, apply: path, database: 'associacao_e2e', evidencePath, log: quiet })
		).rejects.toThrow();
		expect(await readFile(path, 'utf8')).toBe('existente');
		expect(existsSync(evidencePath)).toBe(false);
	});

	it('aborta sem escrever quando o slug pertence a outro conteúdo', async () => {
		const clash = join(dir, 'clash.json');
		await writeManifest(clash, [{ ...items[0], id: prefix + '-outro' }]);
		const before = [await count(contents), await count(uploads), await storedFiles()];
		await expect(
			importPosts({ manifestPath: clash, apply: recovery(), database: 'associacao_e2e', log: quiet })
		).rejects.toThrow('Slug já usado');
		await expect(importPosts({ manifestPath: clash, log: quiet })).rejects.toThrow('Slug já usado');
		expect([await count(contents), await count(uploads), await storedFiles()]).toEqual(before);
	});

	it('reverte itens não editados e recusa depois de uma edição', async () => {
		await expect(
			restorePosts({ recoveryPath: applied, database: 'associacao', log: quiet })
		).rejects.toThrow('--database');
		const elsewhere = join(dir, 'elsewhere.json');
		const record = JSON.parse(await readFile(applied, 'utf8'));
		await writeFile(
			elsewhere,
			JSON.stringify({ ...record, server: 'prod.example.org:5432/associacao_e2e' })
		);
		await expect(
			restorePosts({ recoveryPath: elsewhere, database: 'associacao_e2e', log: quiet })
		).rejects.toThrow('pertence à base');
		// Another item now uses the imported image: restore must keep that upload.
		const [news0] = await db
			.select()
			.from(contents)
			.where(eq(contents.id, prefix + '-noticia'));
		const shared = news0.published!.images[0];
		await saveContent(admin, {
			kind: 'news',
			publish: true,
			content: {
				title: 'Outra notícia',
				summary: 'Usa a mesma imagem importada.',
				blocks: [{ type: 'paragraph', text: 'Texto.' }],
				images: [shared]
			}
		});
		// Leave the reference only in the published version, so that clause is tested alone.
		const [other] = await db.select().from(contents).where(eq(contents.ownerId, adminId));
		await db
			.update(contents)
			.set({ draft: { ...other.draft, images: [] } })
			.where(eq(contents.id, other.id));
		const uploadsBefore = await count(uploads);
		const removed = await restorePosts({
			recoveryPath: applied,
			database: 'associacao_e2e',
			log: quiet
		});
		expect(removed.removed).toHaveLength(2);
		expect(await ours()).toHaveLength(0);
		expect(await count(uploads)).toBe(uploadsBefore);
		expect(removed.orphanKeys).toEqual([]);
		expect(await db.select().from(uploads).where(eq(uploads.id, shared))).toHaveLength(1);
		const restoreAudit = () =>
			db
				.select()
				.from(audit)
				.where(
					and(eq(audit.action, 'content:import-restore'), like(audit.target, '%' + prefix + '%'))
				);
		expect(await restoreAudit()).toHaveLength(1);
		const allRestoreAudits = async () =>
			(await db.select().from(audit).where(eq(audit.action, 'content:import-restore'))).length;
		const auditsBefore = await allRestoreAudits();
		const again = await restorePosts({ recoveryPath: applied, database: 'associacao_e2e', log: quiet });
		expect(again).toEqual({ removed: [], orphanKeys: [] });
		expect(await restoreAudit()).toHaveLength(1);
		expect(await allRestoreAudits()).toBe(auditsBefore);
		const second = recovery();
		await importPosts({ manifestPath, apply: second, database: 'associacao_e2e', log: quiet });
		const [news] = await db
			.select()
			.from(contents)
			.where(eq(contents.id, prefix + '-noticia'));
		await saveContent(admin, {
			id: news.id,
			kind: 'news',
			version: news.version,
			publish: true,
			content: { ...news.published, title: 'Título editado' }
		});
		await expect(
			restorePosts({ recoveryPath: second, database: 'associacao_e2e', log: quiet })
		).rejects.toThrow('editados');
		expect(await ours()).toHaveLength(2);
	});

	it('reverter mantém uma imagem usada só num rascunho', async () => {
		const id = prefix + '-rascunho';
		const path = recovery();
		await writeManifest(join(dir, 'rascunho.json'), [{ ...items[0], id, slug: id }]);
		await importPosts({
			manifestPath: join(dir, 'rascunho.json'),
			apply: path,
			database: 'associacao_e2e',
			log: quiet
		});
		const [imported] = await db.select().from(contents).where(eq(contents.id, id));
		const image = imported.published!.images[0];
		await saveContent(admin, {
			kind: 'news',
			publish: false,
			content: { title: 'Rascunho com a imagem importada', images: [image] }
		});
		const result = await restorePosts({ recoveryPath: path, database: 'associacao_e2e', log: quiet });
		expect(result).toEqual({ removed: [id], orphanKeys: [] });
		expect(await db.select().from(uploads).where(eq(uploads.id, image))).toHaveLength(1);
	});

	it('reverter apaga a imagem que só o lote usava e lista a sua chave', async () => {
		const solo = join(dir, 'solo.json');
		await writeManifest(solo, [{ ...items[0], id: prefix + '-solo', slug: prefix + '-solo' }]);
		const path = recovery();
		await importPosts({ manifestPath: solo, apply: path, database: 'associacao_e2e', log: quiet });
		const [{ uploads: files }] = JSON.parse(await readFile(path, 'utf8')).items;
		expect(files).toHaveLength(1);
		const removed = await restorePosts({ recoveryPath: path, database: 'associacao_e2e', log: quiet });
		expect(removed).toEqual({ removed: [prefix + '-solo'], orphanKeys: [files[0].key] });
		expect(await db.select().from(uploads).where(eq(uploads.id, files[0].id))).toHaveLength(0);
	});

	it('recusa reverter um item retirado no painel, mesmo com o texto igual', async () => {
		const withdrawn = join(dir, 'withdrawn.json');
		const id = prefix + '-retirado';
		await writeManifest(withdrawn, [{ ...items[1], id, slug: id }]);
		const path = recovery();
		await importPosts({ manifestPath: withdrawn, apply: path, database: 'associacao_e2e', log: quiet });
		await withdrawContent(admin, id, 1);
		await expect(
			restorePosts({ recoveryPath: path, database: 'associacao_e2e', log: quiet })
		).rejects.toThrow('editados');
		const [row] = await db.select().from(contents).where(eq(contents.id, id));
		expect(row.status).toBe('withdrawn');
	});

	it('regista a falha quando a prova não pode ser escrita e nunca escreve sobre o manifesto', async () => {
		const path = recovery();
		await expect(
			importPosts({
				manifestPath,
				apply: path,
				database: 'associacao_e2e',
				evidencePath: join(dir, 'pasta-inexistente', 'prova.json'),
				log: quiet
			})
		).rejects.toThrow();
		expect(JSON.parse(await readFile(path, 'utf8'))).toMatchObject({
			failed: true,
			database: 'associacao_e2e',
			server: expect.stringContaining('/associacao_e2e'),
			storage: expect.stringContaining('disco local'),
			orphanKeys: []
		});
		const before = await readFile(manifestPath, 'utf8');
		await expect(
			importPosts({ manifestPath, evidencePath: manifestPath, log: quiet })
		).rejects.toThrow('--evidence');
		await symlink(manifestPath, join(dir, 'alias.json'));
		await expect(
			importPosts({ manifestPath, evidencePath: join(dir, 'alias.json'), log: quiet })
		).rejects.toThrow('--evidence');
		expect(await readFile(manifestPath, 'utf8')).toBe(before);
		const sameAsRecovery = recovery();
		await expect(
			importPosts({
				manifestPath,
				apply: sameAsRecovery,
				database: 'associacao_e2e',
				evidencePath: sameAsRecovery,
				log: quiet
			})
		).rejects.toThrow('--evidence');
		expect(JSON.parse(await readFile(sameAsRecovery, 'utf8'))).toMatchObject({ failed: true });
	});

	it('lista as chaves órfãs no erro quando nem o registo da falha pode ser escrito', async () => {
		const failing = join(dir, 'double.json');
		await writeManifest(failing, [
			{ ...items[0], id: prefix + '-dupla', slug: prefix + '-dupla', images: [poster, poster] }
		]);
		const real = vi.mocked(storeFile).getMockImplementation()!;
		vi.mocked(storeFile)
			.mockImplementationOnce(real)
			.mockRejectedValueOnce(new Error('falha simulada'));
		const realOpen = vi.mocked(open).getMockImplementation()!;
		vi.mocked(open).mockImplementationOnce((async (...args: Parameters<typeof open>) => {
			const handle = await realOpen(...args);
			return {
				writeFile: async () => {
					throw new Error('disco cheio');
				},
				close: () => handle.close()
			};
		}) as never);
		const before = [await count(contents), await count(uploads)];
		await expect(
			importPosts({ manifestPath: failing, apply: recovery(), database: 'associacao_e2e', log: quiet })
		).rejects.toThrow(/registo da falha não foi escrito[\s\S]*Ficheiros órfãos a remover: image\//);
		expect([await count(contents), await count(uploads)]).toEqual(before);
	});

	it('recusa reverter ids que não foram importados', async () => {
		const forged = join(dir, 'forged.json');
		const record = JSON.parse(await readFile(applied, 'utf8'));
		await writeFile(
			forged,
			JSON.stringify({ ...record, items: [{ ...record.items[0], id: 'page-associacao' }] })
		);
		await expect(
			restorePosts({ recoveryPath: forged, database: 'associacao_e2e', log: quiet })
		).rejects.toThrow('não são importados');
	});

	it('recusa reverter quando só o estado ou só o texto mudou, mesmo na versão 1', async () => {
		const id = prefix + '-estado';
		const path = recovery();
		await writeManifest(join(dir, 'estado.json'), [{ ...items[1], id, slug: id }]);
		await importPosts({
			manifestPath: join(dir, 'estado.json'),
			apply: path,
			database: 'associacao_e2e',
			log: quiet
		});
		const [row] = await db.select().from(contents).where(eq(contents.id, id));
		await db.update(contents).set({ status: 'withdrawn' }).where(eq(contents.id, id));
		await expect(
			restorePosts({ recoveryPath: path, database: 'associacao_e2e', log: quiet })
		).rejects.toThrow('editados');
		await db
			.update(contents)
			.set({ status: 'published', published: { ...row.published!, title: 'Outro título' } })
			.where(eq(contents.id, id));
		await expect(
			restorePosts({ recoveryPath: path, database: 'associacao_e2e', log: quiet })
		).rejects.toThrow('editados');
		const [after] = await db.select().from(contents).where(eq(contents.id, id));
		expect(after.version).toBe(1);
		// Each remaining check on its own: only the version, then only the draft.
		await db
			.update(contents)
			.set({ published: row.published, version: 2 })
			.where(eq(contents.id, id));
		await expect(
			restorePosts({ recoveryPath: path, database: 'associacao_e2e', log: quiet })
		).rejects.toThrow('editados');
		await db
			.update(contents)
			.set({ version: 1, draft: { ...row.draft, title: 'Rascunho alterado' } })
			.where(eq(contents.id, id));
		await expect(
			restorePosts({ recoveryPath: path, database: 'associacao_e2e', log: quiet })
		).rejects.toThrow('editados');
		await db.update(contents).set({ draft: row.draft }).where(eq(contents.id, id));
		await expect(
			restorePosts({ recoveryPath: path, database: 'associacao_e2e', log: quiet })
		).resolves.toMatchObject({ removed: [id] });
	});

	it('ao reverter, nunca apaga ficheiros de candidaturas, documentos nem de itens já removidos', async () => {
		const id = prefix + '-limites';
		const path = recovery();
		await writeManifest(join(dir, 'limites.json'), [{ ...items[0], id, slug: id }]);
		await importPosts({
			manifestPath: join(dir, 'limites.json'),
			apply: path,
			database: 'associacao_e2e',
			log: quiet
		});
		const applicationId = prefix + '-candidatura';
		const email = applicationId + '@example.test';
		await db
			.insert(applications)
			.values({ id: applicationId, email, details: { ...application, email } });
		const extra = [
			{ kind: 'proof', applicationId },
			{ kind: 'image', applicationId },
			{ kind: 'document', applicationId: null },
			{ kind: 'image', applicationId: null },
			{ kind: 'image', applicationId: null }
		].map((file) => {
			const fileId = crypto.randomUUID();
			return { ...file, id: fileId, key: `${file.kind}/${fileId}`, mime: 'image/webp', size: 1 };
		});
		await db.insert(uploads).values(extra);
		try {
			const record = JSON.parse(await readFile(path, 'utf8'));
			const own = record.items[0].uploads;
			// Each guard alone: extra[1] (image linked to an application) and extra[2] (a document)
			// are used by the removed row, so only the application and kind conditions keep them;
			// extra[4] is an unused, unlinked image, so only the "used by the removed rows" rule keeps it.
			const [row] = await db.select().from(contents).where(eq(contents.id, id));
			const images = [...row.published!.images, extra[1].id, extra[2].id];
			const content = { ...row.published!, images };
			await db
				.update(contents)
				.set({ draft: content, published: content })
				.where(eq(contents.id, id));
			record.items[0].inserted = content;
			record.items[0].uploads = [
				...own,
				...[extra[0], extra[1], extra[2], extra[4]].map(({ id: u, key }) => ({ id: u, key }))
			];
			record.items.push({
				id: prefix + '-fantasma',
				slug: prefix + '-fantasma',
				inserted: {},
				uploads: [{ id: extra[3].id, key: extra[3].key }]
			});
			const edited = join(dir, 'limites-editado.json');
			await writeFile(edited, JSON.stringify(record));
			const result = await restorePosts({ recoveryPath: edited, database: 'associacao_e2e', log: quiet });
			expect(result).toEqual({
				removed: [id],
				orphanKeys: own.map((file: { key: string }) => file.key)
			});
			const survivors = await db
				.select()
				.from(uploads)
				.where(
					inArray(
						uploads.id,
						extra.map((file) => file.id)
					)
				);
			expect(survivors).toHaveLength(5);
		} finally {
			await db.delete(uploads).where(
				inArray(
					uploads.id,
					extra.map((file) => file.id)
				)
			);
			await db.delete(applications).where(eq(applications.id, applicationId));
		}
	});

	it('espera pelo bloqueio partilhado com as migrações antes de escrever', async () => {
		const id = prefix + '-bloqueio';
		await writeManifest(join(dir, 'bloqueio.json'), [{ ...items[1], id, slug: id }]);
		const holder = await pool.getConnection();
		try {
			await holder.query('SELECT GET_LOCK(?, 5)', [MAINTENANCE_LOCK]);
			const pending = importPosts({
				manifestPath: join(dir, 'bloqueio.json'),
				apply: recovery(),
				database: 'associacao_e2e',
				log: quiet
			});
			await new Promise((r) => setTimeout(r, 400));
			expect(await db.select().from(contents).where(eq(contents.id, id))).toHaveLength(0);
			await holder.query('DO RELEASE_LOCK(?)', [MAINTENANCE_LOCK]);
			await expect(pending).resolves.toMatchObject({ inserted: [id] });
		} finally {
			await holder.query('DO RELEASE_ALL_LOCKS()');
			holder.release();
		}
	});

	it('exige DATABASE_URL e um valor em cada opção da linha de comandos', async () => {
		const url = process.env.DATABASE_URL;
		try {
			delete process.env.DATABASE_URL;
			await expect(importPosts({ manifestPath, log: quiet })).rejects.toThrow(
				'DATABASE_URL não está definido'
			);
		} finally {
			process.env.DATABASE_URL = url;
		}
		expect(argument(['--manifest', 'm.json'], '--manifest')).toBe('m.json');
		expect(argument(['--manifest', 'm.json'], '--apply')).toBeUndefined();
		expect(() => argument(['--apply', '--database', 'associacao'], '--apply')).toThrow(
			'precisa de um valor'
		);
		expect(() => argument(['--manifest'], '--manifest')).toThrow('precisa de um valor');
		// The CLI must also start when invoked through a symlinked path.
		const script = resolve('scripts/import-posts.ts');
		const link = join(dir, 'import-posts-link.ts');
		await symlink(script, link);
		expect(isEntry(pathToFileURL(script).href, link)).toBe(true);
		expect(isEntry(pathToFileURL(script).href, script)).toBe(true);
		expect(isEntry(pathToFileURL(script).href, resolve('scripts/seed.ts'))).toBe(false);
		expect(isEntry(pathToFileURL(script).href, undefined)).toBe(false);
	});
});
