import { readFile, writeFile } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';

const root = new URL('../', import.meta.url);
const template = await readFile(new URL('.env.example', root), 'utf8');
const config = template
	.replace('replace-with-at-least-32-random-characters', randomBytes(32).toString('hex'))
	.replace('replace-with-64-hex-characters', randomBytes(32).toString('hex'));
try {
	await writeFile(new URL('.env', root), config, { flag: 'wx', mode: 0o600 });
	console.log('.env criado com segredos próprios. Configura DATABASE_URL antes de migrar.');
} catch (error) {
	if (error.code !== 'EEXIST') throw error;
	console.log('.env já existe: configuração e segredos preservados.');
}
