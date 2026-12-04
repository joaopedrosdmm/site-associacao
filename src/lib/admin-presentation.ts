import { association } from './association';
const allSections = [
	'Visão geral',
	'Notícias e atividades',
	'Vantagens locais',
	'Páginas',
	'Documentos',
	'Candidaturas',
	'E-mails',
	'Auditoria'
] as const;
export const adminSections = allSections.filter(
	(name) => name !== 'Vantagens locais' || association.features.partners
);
export function adminSection(value: string | null) {
	return adminSections.find((name) => name === value) ?? 'Visão geral';
}
export function dashboardLink(section: string) {
	return section === 'Visão geral'
		? '/admin'
		: '/admin?section=' + encodeURIComponent(adminSection(section));
}
export const applicationStates: Record<string, string> = {
	review: 'Em análise',
	changes: 'Correções',
	payment: 'Aguarda confirmação bancária',
	active: 'Admissão concluída',
	rejected: 'Rejeitada'
};
const actions: Record<string, string> = {
	'content:publish': 'Publicação',
	'content:draft': 'Rascunho guardado',
	'content:withdraw': 'Publicação retirada',
	'content:import': 'Publicação importada das redes sociais',
	'content:import-restore': 'Importação revertida',
	'application:approve': 'Candidatura aprovada',
	'application:activate': 'Admissão concluída',
	'application:changes': 'Correções solicitadas',
	'application:rejected': 'Candidatura rejeitada',
	'application:correct': 'Dados corrigidos'
};
export function auditLabel(value: string) {
	return actions[value] ?? value;
}
export function historyLabel(value: string) {
	const separator = value.indexOf(':');
	const action = 'application:' + value.slice(0, separator);
	return separator >= 0 && actions[action] ? actions[action] + value.slice(separator) : value;
}
