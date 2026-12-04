import { describe, expect, it } from 'vitest';
import { association } from '../src/lib/association';
import {
	applicationRef,
	calendarDate,
	eventDate,
	attachmentName,
	lisbonDateTime
} from '../src/lib/presentation';
describe('public dates and document names', () => {
	it('keeps calendar days and validates impossible dates', () => {
		expect(calendarDate('2026-10-25')).toBe('25 de outubro de 2026');
		expect(calendarDate('2026-02-30')).toBe('');
		expect(eventDate({ starts: '2026-12-31', ends: '2027-01-01' })).toBe(
			'31 de dezembro de 2026 a 1 de janeiro de 2027'
		);
		expect(eventDate({ starts: '2026-10-25', ends: '2026-10-25' })).toBe('25 de outubro de 2026');
		expect(eventDate({ starts: '2026-10-25', time: '14:30' })).toBe(
			'25 de outubro de 2026 · 14:30'
		);
		expect(lisbonDateTime('2026-07-01T23:30:00Z')).toContain('02/07/2026');
	});
	it('supports old content, distinct fallbacks and explicit names', () => {
		const content = { title: 'Plano', attachments: ['a', 'b'] };
		expect(attachmentName(content, 'a')).toBe('Plano — 1');
		expect(attachmentName(content, 'b')).toBe('Plano — 2');
		expect(attachmentName({ ...content, attachmentNames: { a: 'Orçamento' } }, 'a')).toBe(
			'Orçamento'
		);
		expect(attachmentName({ title: 'Plano', attachments: ['a'] }, 'a')).toBe('Plano');
	});
});

import {
	adminSection,
	dashboardLink,
	auditLabel,
	historyLabel
} from '../src/lib/admin-presentation';
import { draftSchema, validateKind, RuleError } from '../src/lib/validation';
it('translates administrative history without changing the note and rejects unknown sections', () => {
	expect(historyLabel('correct: nova morada: Lisboa')).toBe(
		'Dados corrigidos: nova morada: Lisboa'
	);
	expect(historyLabel('Registo histórico original')).toBe('Registo histórico original');
	expect(auditLabel('content:publish')).toBe('Publicação');
	expect(auditLabel('legacy')).toBe('legacy');
	expect(adminSection('private@example.test')).toBe('Visão geral');
	expect(dashboardLink('private@example.test')).toBe('/admin?section=Vis%C3%A3o%20geral');
});
it('associates required publication fields with visible controls', () => {
	try {
		validateKind('activity', draftSchema.parse({ title: 'Atividade de teste' }));
		throw new Error('Expected validation');
	} catch (error) {
		expect(error).toBeInstanceOf(RuleError);
		expect((error as RuleError).fieldErrors).toEqual({
			starts: 'Indique a data da atividade.',
			location: 'Indique o local da atividade.'
		});
	}
});
describe('application reference', () => {
	it('shows a short uppercase reference from the internal id', () =>
		expect(applicationRef('3f9a2c1b-0000-4000-8000-000000000000')).toBe(
			association.name + '-3F9A2C1B'
		));
});
