import { association } from './association';
/** Short, readable application reference for people; the full UUID stays the internal id. */
export function applicationRef(id: string) {
	return association.name + '-' + id.slice(0, 8).toUpperCase();
}
/** Calendar dates stay in their written day, independently of the viewer's time zone. */
export function calendarDate(value?: string) {
	if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return '';
	const date = new Date(value + 'T12:00:00Z');
	if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) return '';
	return new Intl.DateTimeFormat('pt-PT', {
		day: 'numeric',
		month: 'long',
		year: 'numeric',
		timeZone: 'UTC'
	}).format(date);
}
export function eventDate(content: { starts?: string; ends?: string; time?: string }) {
	const start = calendarDate(content.starts);
	if (!start) return '';
	return (
		start +
		(content.ends && content.ends !== content.starts ? ' a ' + calendarDate(content.ends) : '') +
		(content.time ? ' · ' + content.time : '')
	);
}
/** True once the activity's last day (ends, else starts) is before today's date in Lisbon. */
export function eventPast(content: { starts?: string; ends?: string }, now = new Date()) {
	const last = content.ends || content.starts;
	if (!last || !/^\d{4}-\d{2}-\d{2}$/.test(last)) return false;
	return last < now.toLocaleDateString('en-CA', { timeZone: 'Europe/Lisbon' });
}
export function attachmentName(
	content: { title: string; attachments: string[]; attachmentNames?: Record<string, string> },
	id: string
) {
	return (
		content.attachmentNames?.[id]?.trim() ||
		(content.title || 'Documento') +
			(content.attachments.length > 1 ? ' — ' + (content.attachments.indexOf(id) + 1) : '')
	);
}
export function lisbonDateTime(value: Date | string) {
	return new Intl.DateTimeFormat('pt-PT', {
		day: '2-digit',
		month: '2-digit',
		year: 'numeric',
		hour: '2-digit',
		minute: '2-digit',
		timeZone: 'Europe/Lisbon'
	}).format(new Date(value));
}
