import { describe, expect, it, vi } from 'vitest';
import sharp from 'sharp';
import { allowedWidth, cachedImageCount, resizedImage } from '../src/lib/server/media-resize';

const png = (width: number) =>
	sharp({ create: { width, height: width, channels: 3, background: '#112d4a' } })
		.png()
		.toBuffer()
		.then((b) => new Uint8Array(b));

describe('media resizing', () => {
	it('accepts only the listed widths', () => {
		expect(allowedWidth('480')).toBe(480);
		expect(allowedWidth('720')).toBe(720);
		expect(allowedWidth('960')).toBe(960);
		for (const value of ['', null, '481', '2000', '480px', '-480'])
			expect(allowedWidth(value)).toBeNull();
	});
	it('resizes to WebP, never enlarges and reuses the cached copy', async () => {
		const original = vi.fn(() => png(1600));
		const first = await resizedImage('test-a', 480, original);
		const meta = await sharp(first!).metadata();
		expect(meta.format).toBe('webp');
		expect(meta.width).toBe(480);
		expect(await resizedImage('test-a', 480, original)).toBe(first);
		expect(original).toHaveBeenCalledTimes(1);
		const small = await resizedImage('test-b', 960, () => png(300));
		expect((await sharp(small!).metadata()).width).toBe(300);
	});
	it('keeps at most 50 cached copies and evicts the least recently used', async () => {
		const bytes = await png(40);
		const kept = vi.fn(async () => bytes);
		await resizedImage('lru-kept', 480, kept);
		for (let i = 0; i < 60; i++) {
			await resizedImage('lru-' + i, 480, async () => bytes);
			await resizedImage('lru-kept', 480, kept);
		}
		expect(cachedImageCount()).toBe(50);
		expect(kept).toHaveBeenCalledTimes(1);
	});
	it('shares one encode between concurrent requests', async () => {
		const original = vi.fn(() => png(800));
		const [a, b] = await Promise.all([
			resizedImage('concurrent', 480, original),
			resizedImage('concurrent', 480, original)
		]);
		expect(a).toBe(b);
		expect(original).toHaveBeenCalledTimes(1);
	});
	it('returns null for an unreadable image and does not cache the failure', async () => {
		const broken = vi.fn(async () => new Uint8Array([1, 2, 3]));
		expect(await resizedImage('broken', 480, broken)).toBeNull();
		expect(await resizedImage('broken', 480, broken)).toBeNull();
		expect(broken).toHaveBeenCalledTimes(2);
	});
});
