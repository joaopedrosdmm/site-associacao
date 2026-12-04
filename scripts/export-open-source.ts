// Builds the public, unbranded copy of the committed code in a new folder.
// Usage: npm run export:open-source -- <new folder outside the repository>
// open-source/manifest.json lists what is removed and renamed; open-source/overlay holds the example
// instance (identity, data, logo, README). The copy is refused if any private value remains.
import { execFileSync } from 'node:child_process';
import { cp, mkdir, readFile, readdir, rm, writeFile, stat } from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';
import { association } from '../src/lib/association';
import { site, board } from '../src/lib/site';

const root = resolve(import.meta.dirname, '..');
const target = resolve(process.argv[2] ?? '');
if (!process.argv[2]) throw new Error('Indica a pasta de destino.');
if (!relative(root, target).startsWith('..'))
	throw new Error('O destino tem de ficar fora do repositório.');
if (await stat(target).catch(() => null)) throw new Error('O destino já existe: ' + target);
const git = (...args: string[]) => execFileSync('git', args, { cwd: root, encoding: 'utf8' });
if (git('status', '--porcelain', '--untracked-files=no').trim())
	throw new Error('Há alterações por gravar: a exportação usa só o último commit.');

const manifest = JSON.parse(await readFile(join(root, 'open-source/manifest.json'), 'utf8')) as {
	remove: string[];
	replace: [string, string][];
	forbidden: string[];
};
await mkdir(target, { recursive: true });
execFileSync('sh', ['-c', 'git archive --format=tar HEAD | tar -x -C "$1"', 'sh', target], {
	cwd: root
});
await cp(join(target, 'open-source/overlay'), target, { recursive: true });
for (const path of manifest.remove) await rm(join(target, path), { recursive: true, force: true });

async function* files(dir: string): AsyncGenerator<string> {
	for (const entry of await readdir(dir, { withFileTypes: true }))
		if (entry.isDirectory()) yield* files(join(dir, entry.name));
		else yield join(dir, entry.name);
}
// Private values of this installation that must never reach the public copy.
const privateValues = [
	...manifest.forbidden,
	site.phone,
	site.iban.replace(/\s/g, ''),
	site.iban,
	site.nif,
	association.membershipUrl,
	association.instagram,
	association.facebook,
	...board.flatMap((group) => group.people.map(([name]) => String(name)))
]
	.filter((value) => value.trim().length > 3)
	.map((value) => value.toLowerCase());
const leaks: string[] = [];
let count = 0;
for await (const file of files(target)) {
	count++;
	const bytes = await readFile(file);
	if (bytes.includes(0)) {
		leaks.push(relative(target, file) + ': ficheiro binário por rever');
		continue;
	}
	let text = bytes.toString('utf8');
	for (const [from, to] of manifest.replace) text = text.split(from).join(to);
	await writeFile(file, text);
	const lower = text.toLowerCase();
	for (const value of privateValues)
		if (lower.includes(value)) leaks.push(relative(target, file) + ': ' + value);
}
if (leaks.length) {
	console.error(leaks.join('\n'));
	throw new Error(`Exportação recusada: ${leaks.length} vestígios privados em ${target}.`);
}
console.log(`Cópia pública em ${target}: ${count} ficheiros, sem vestígios privados.`);
