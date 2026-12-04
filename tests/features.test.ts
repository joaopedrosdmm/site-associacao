import { afterEach, describe, expect, it, vi } from 'vitest';
import { association } from '../src/lib/association';

// Each case loads the modules again with the optional modules switched off.
async function withFeatures(features: { membership: boolean; partners: boolean }) {
	vi.resetModules();
	vi.doMock('../src/lib/association', () => ({ association: { ...association, features } }));
	return {
		sections: (await import('../src/lib/admin-presentation')).adminSections,
		join: (await import('../src/routes/aderir/+page.server')).load
	};
}
afterEach(() => {
	vi.doUnmock('../src/lib/association');
	vi.resetModules();
});
describe('optional modules', () => {
	it('hides the partners tab and the join page when switched off', async () => {
		const off = await withFeatures({ membership: false, partners: false });
		expect(off.sections).not.toContain('Vantagens locais');
		expect(() => off.join()).toThrow(expect.objectContaining({ status: 404 }));
	});
	it('keeps both when switched on', async () => {
		const on = await withFeatures({ membership: true, partners: true });
		expect(on.sections).toContain('Vantagens locais');
		expect(on.join()).toBeUndefined();
	});
});
