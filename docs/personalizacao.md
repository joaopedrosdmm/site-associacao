# Configurar para a tua organização

O site serve dois tipos de organização sem mudar o código:

| Perfil                             | Para quem                                                                                                                | Módulos                       |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ----------------------------- |
| **Associação com sócios**          | Associações de moradores, culturais, desportivas ou de pais, com quotas e órgãos sociais                                 | Adesão e parceiros ligados    |
| **Coletivo de intervenção cívica** | Movimentos e coletivos que fazem pressão social ou política sobre um tema (habitação, mobilidade, ambiente…), sem quotas | Adesão e parceiros desligados |

Nos dois casos ficam as notícias, as atividades, os documentos (posições, propostas, cartas abertas), as páginas institucionais, os contactos e o painel com dois fatores de autenticação.

A configuração vive em quatro ficheiros. Começa por eles antes de publicar conteúdos.

## 1. Identidade pública: `src/lib/association.ts`

É informação enviada ao navegador: nunca coloques aqui segredos, contas ou dados bancários.

| Campo                                     | O que é                                                                                                                 |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `name`, `title`                           | Sigla curta (cabe no cabeçalho) e nome completo                                                                         |
| `area`, `location`                        | Zona ou tema de atuação e a linha de localização                                                                        |
| `tagline`, `encounters`, `badge`          | Frase do título da página, frase dos encontros e as três linhas do selo da fotografia e do rodapé                       |
| `email`, `phone`, `instagram`, `facebook` | Contactos de reserva; vazios não geram ligações. Os contactos publicados no painel prevalecem                           |
| `showMark`                                | `true` mostra o logótipo de `Mark.svelte`; `false` mostra só a sigla e a zona                                           |
| `heroImage`, `heroAlt`, `heroCredit`      | Fotografia da página inicial em `static/images`, texto alternativo e crédito. Vazio mostra um painel com o nome da zona |
| `shareImage`                              | Imagem de pré-visualização nas redes sociais (1200 × 630); vazio omite-a                                                |
| `membershipUrl`                           | Formulário externo de inscrição de sócios (por exemplo, QuotaGest), aberto pelo botão de `/aderir`                      |
| `fees`                                    | Quota mensal mínima e joia de inscrição, em cêntimos; os textos e os resumos de pagamento usam estes valores            |
| `features`                                | Módulos opcionais, ver abaixo                                                                                           |
| `siteCredit`, `sourceCode`                | "Site por …" e a ligação "Código aberto" no rodapé; vazios escondem-nos                                                 |

### Módulos opcionais

```ts
features: { membership: true, partners: true }
```

- **`membership: false`** esconde `/aderir`, os botões "Torna-te sócio", a quota da página inicial e a faixa de contribuição. Usa-o num coletivo sem quotas; as pessoas participam pelos contactos, pelas atividades e pelas redes sociais.
- **`partners: false`** esconde `/vantagens` e o separador "Vantagens locais" do painel. Usa-o se não tiveres acordos com comércio ou parceiros.

## 2. Dados da organização: `src/lib/site.ts`

Usados nos e-mails do painel e pelo `npm run db:seed`:

- `site`: IBAN, beneficiário e NIF; o nome e os contactos vêm de `association.ts`. Os dados bancários só aparecem nas instruções privadas enviadas após aprovar uma candidatura de sócio.
- `board`: órgãos sociais como `[nome, cargo, fotografia]`; um caminho vazio mostra as iniciais. Num coletivo, usa-o para o núcleo ou a comissão coordenadora, ou deixa a lista vazia.
- `welcome`, `presidentMessage`, `activityPlan`: textos iniciais da apresentação, da mensagem da direção e do plano de atividades.
- `associationImage` e `documents`: imagem da página "A Associação" e PDFs iniciais, com caminhos em `static/`.

Depois de preparar a base, `npm run db:seed` publica estes conteúdos uma única vez; a partir daí edita-os no painel. Se preferires começar com textos fictícios, usa `npm run db:seed:demo`.

## 3. Logótipo: `src/lib/components/Mark.svelte`

Substitui o SVG de exemplo pelo logótipo da tua organização, mantendo `class="brand-logo"` e usando `currentColor` nas partes que devem seguir a cor do texto. Atualiza também `static/favicon.svg`. Sem logótipo, põe `showMark: false`.

## 4. Endereços antigos: `src/lib/server/redirects.ts`

Se o site novo substitui outro (por exemplo, WordPress), lista aqui os endereços antigos e os novos destinos. Recebem um redirecionamento 301 e mantêm os links partilhados a funcionar.

## Textos e regras que pedem código

| O quê                                                               | Onde                                                                                                                                |
| ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Textos da página inicial (título, objetivos, faixa de contribuição) | `src/routes/+page.svelte`                                                                                                           |
| Ligações do menu e do rodapé                                        | `src/routes/+layout.svelte`                                                                                                         |
| Cores e tipografia                                                  | `src/app.css`                                                                                                                       |
| Registo oficial de sócios (o texto refere o QuotaGest)              | `ApplicationReview.svelte`, `src/lib/server/workflows.ts`, `src/routes/admin/editor/+page.svelte`, `src/routes/[page]/+page.svelte` |

Num coletivo de intervenção cívica, revê sobretudo os textos da página inicial: o exemplo fala de bairro e de sócios. Troca-os pela causa, pelo que defendem e por como alguém se pode juntar.

## Conteúdos no painel

Entra em `/admin/login`, guarda o rascunho, verifica a pré-visualização e publica.

| Conteúdo                           | O que preparar                                                              |
| ---------------------------------- | --------------------------------------------------------------------------- |
| Apresentação e mensagem da direção | História, missão e textos aprovados                                         |
| Órgãos sociais ou coordenação      | Pessoas, funções e fotografias autorizadas                                  |
| Contactos                          | E-mail, telefone e morada públicos                                          |
| Notícias e atividades              | Título, resumo, texto; nas atividades, data e local                         |
| Documentos                         | PDF próprio, categoria e ano; o plano usa a categoria `Plano de Atividades` |
| Vantagens (se ligadas)             | Estabelecimento com representante confirmado e condições e datas da oferta  |

## Antes de recolher dados reais

- Publica estatutos ou regulamento e revê a informação de privacidade: finalidades, retenção e acesso aos dados.
- Confirma com a direção os dados bancários, a quota e o processo de registo de sócios, se usares a adesão.
- Configura domínio HTTPS, base MariaDB privada, backups, caixa SMTP do domínio (com SPF e DKIM) e uma pasta privada para os ficheiros fora de `public_html`. O arranque recusa configuração incompleta, transporte de e-mail local e ficheiros dentro de `public_html`.
- Só marca `LAUNCH_APPROVED=true` após revisão. `COMMUNITY_PHOTO_APPROVED=true` exige uma fotografia autorizada.
- Usa apenas fotografias e documentos com autorização para os publicares.

A publicação num alojamento cPanel está em [operação](operations.md#publicar-num-alojamento-cpanel).
