// Configuração pública: nunca incluir aqui segredos, contas de acesso ou dados bancários.
// Este é um exemplo fictício; o guia docs/personalizacao.md explica cada campo.
export const association = {
	name: 'AE',
	title: 'Associação Exemplo',
	area: 'O nosso bairro',
	location: 'O nosso bairro · Portugal',
	tagline: 'Um bairro feito por todos.',
	email: 'geral@example.org',
	phone: '',
	showMark: true,
	instagram: '',
	facebook: '',
	// Deixar os caminhos vazios até adicionar materiais autorizados.
	heroImage: '',
	heroAlt: '',
	heroCredit: '',
	shareImage: '',
	// Página externa de inscrição de sócios (por exemplo, um formulário do QuotaGest).
	membershipUrl: 'https://example.org/inscricao',
	// Quota mensal mínima e joia de inscrição, em cêntimos.
	fees: { monthly: 100, joining: 1000 },
	encounters: 'Encontros que aproximam vizinhos.',
	// Três linhas curtas do selo da fotografia inicial e do rodapé.
	badge: ['+ Bairro', '+ Comunidade', '+ Futuro'],
	// Módulos opcionais. Sem adesão, desaparecem /aderir, os botões de sócio e as quotas da página inicial;
	// sem parceiros, desaparecem /vantagens e o separador "Vantagens locais" do painel.
	features: { membership: true, partners: true },
	// Autor do site, no fundo do rodapé. Nome vazio esconde o crédito; sem endereço, fica sem ligação.
	siteCredit: { name: '', url: '' },
	// Ligação "Código aberto" no rodapé; vazio esconde-a.
	sourceCode: 'https://github.com/joaopedrosdmm/site-associacao'
};
