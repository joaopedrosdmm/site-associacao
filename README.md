# Site para associações e coletivos

Um site em português para **associações** (de moradores, culturais, desportivas…) e **coletivos de intervenção cívica** publicarem notícias, atividades, documentos e posições, com um painel reservado à direção. Opcionalmente, recebe candidaturas a sócio com quota e joia e mostra vantagens de parceiros locais.

Nasceu como o site de uma associação de moradores em Lisboa e foi separado da sua identidade para qualquer organização o poder usar. Código sob a licença [MIT](LICENSE).

## Começar

Precisas de **Node.js 24, MariaDB 11.4 e Git**. O [guia de instalação](docs/instalacao.md) cobre a base de dados, os segredos locais e o primeiro acesso ao painel.

```sh
npm install
npm run setup:local
npm run db:migrate
npm run db:seed
npm run dev
```

Abre [localhost:5173](http://localhost:5173). Vês a **Associação Exemplo**, uma organização fictícia.

## Configurar para a tua organização

Segue o guia [Configurar para a tua organização](docs/personalizacao.md). Em resumo:

1. **Identidade** em `src/lib/association.ts`: nome, zona ou causa, contactos, redes sociais, imagens e módulos.
2. **Dados** em `src/lib/site.ts`: órgãos sociais, textos iniciais, dados bancários e documentos.
3. **Logótipo** em `src/lib/components/Mark.svelte`.
4. **Endereços antigos** em `src/lib/server/redirects.ts`, se substituíres outro site.

Para um **coletivo sem quotas** (por exemplo, um movimento de pressão social sobre habitação ou mobilidade), desliga a adesão e as vantagens:

```ts
features: { membership: false, partners: false }
```

## O que inclui

- Páginas institucionais, notícias, atividades, documentos e contactos.
- Painel com código por e-mail e segundo fator (aplicação autenticadora), rascunhos, pré-visualização e auditoria.
- Adesão opcional: quota, joia, doação única e ligação a um registo externo de sócios (por exemplo, QuotaGest). Sem pagamentos online.
- Vantagens opcionais de estabelecimentos validados pela direção.
- Testes de regras, integração com MariaDB e percursos de navegador.

## Publicar

Corre num alojamento com **Node.js 24 e MariaDB**, por exemplo um plano cPanel com "Setup Node.js App", com ficheiros privados fora de `public_html` e e-mail por **SMTP**. O passo a passo está em [operação](docs/operations.md#publicar-num-alojamento-cpanel). Não é um site estático.

## Contribuir

Vê [CONTRIBUTING.md](CONTRIBUTING.md) e, para vulnerabilidades, [SECURITY.md](SECURITY.md).

| Local                                       | Responsabilidade                                                    |
| ------------------------------------------- | ------------------------------------------------------------------- |
| `src/lib/association.ts`, `src/lib/site.ts` | Identidade e dados da organização                                   |
| `src/routes`                                | Páginas públicas, administração e interfaces HTTP                   |
| `src/lib/server`                            | Dados, autorização, autenticação, armazenamento e e-mail            |
| `src/lib/components`                        | Conteúdos, adesão e revisão administrativa                          |
| `scripts`                                   | Configuração local, migrações, conteúdos iniciais e administradores |
| `tests`                                     | Regras, integração e percursos de navegador                         |
