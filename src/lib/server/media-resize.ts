import sharp from 'sharp';
import { imageWidths } from '../media';

const cacheLimit = 50;
// Promises, not bytes, so concurrent first requests for one image share a single encode.
const cache = new Map<string, Promise<Uint8Array<ArrayBuffer> | null>>();

/** Listed widths only; anything else serves the stored original. */
export function allowedWidth(value: string | null) {
	const width = Number(value);
	return (imageWidths as readonly number[]).includes(width) ? width : null;
}

async function encode(original: Uint8Array, width: number) {
	try {
		return Uint8Array.from(
			await sharp(original, { limitInputPixels: 25_000_000 })
				.resize({ width, withoutEnlargement: true })
				.webp({ quality: 72 })
				.toBuffer()
		);
	} catch {
		return null;
	}
}

/**
 * Resized WebP copy, kept in a small per-process LRU because media responses are not cacheable.
 * Resolves to null when the stored image cannot be resized, so the caller serves the original.
 */
export function resizedImage(id: string, width: number, original: () => Promise<Uint8Array>) {
	const key = id + ':' + width;
	let pending = cache.get(key);
	if (pending) cache.delete(key);
	else pending = original().then((bytes) => encode(bytes, width));
	cache.set(key, pending);
	if (cache.size > cacheLimit) cache.delete(cache.keys().next().value!);
	// Failures are not cached, so a later request can try again.
	pending.then(
		(bytes) => {
			if (!bytes && cache.get(key) === pending) cache.delete(key);
		},
		() => {
			if (cache.get(key) === pending) cache.delete(key);
		}
	);
	return pending;
}

export function cachedImageCount() {
	return cache.size;
}
