import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
function key() {
	const value = process.env.DATA_ENCRYPTION_KEY;
	if (!value || !/^[a-f0-9]{64}$/i.test(value))
		throw new Error('DATA_ENCRYPTION_KEY must contain 32 random bytes in hex.');
	return Buffer.from(value, 'hex');
}
export function seal(value: string) {
	const iv = randomBytes(12);
	const cipher = createCipheriv('aes-256-gcm', key(), iv);
	const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
	return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64');
}
export function unseal(value: string) {
	const b = Buffer.from(value, 'base64');
	const decipher = createDecipheriv('aes-256-gcm', key(), b.subarray(0, 12));
	decipher.setAuthTag(b.subarray(12, 28));
	return Buffer.concat([decipher.update(b.subarray(28)), decipher.final()]).toString('utf8');
}
