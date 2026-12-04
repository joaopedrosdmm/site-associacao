# Operar o site

O site gere conteúdos e candidaturas. **O QuotaGest é o único registo de sócios, quotas, recibos e renovações.** Candidatos e sócios não têm contas no site.

## Acesso da direção

O endereço é `/admin/login` (localmente, http://localhost:5173/admin/login). Não aparece no menu, rodapé, sitemap ou ligações públicas. Entregar diretamente a cada administrador. O endereço, por si só, não concede acesso: é necessário código por e-mail e segundo fator na aplicação autenticadora.

A ferramenta abaixo cria o administrador ou recupera o acesso existente, substituindo o segredo TOTP e revogando as sessões anteriores. Executar no ambiente do projeto, após confirmar identidade e autorização. Guardar o URI apresentado diretamente no autenticador, sem copiar para documentação, tickets ou logs partilhados. Não é necessário número de sócio para uma conta administrativa.

```sh
npm run admin -- administrador@example.pt 'Nome do administrador'
```

Para retirar um acesso, o operador autorizado desativa `administrators.enabled` e revoga as sessões dessa conta na base de dados; não apagar conteúdos ou candidaturas. A recuperação exige acesso operacional à base e à chave `DATA_ENCRYPTION_KEY`.

## Publicar conteúdos

1. Receber texto, autoria e ficheiros por e-mail. Rever informação e direitos antes de publicar.
2. No dashboard, abrir Notícias e atividades e criar Notícia ou Atividade.
3. Preencher título, resumo, autoria pública, blocos de texto, imagens e PDFs. Atividades exigem data e local; hora e fim são opcionais, com referência a Lisboa.
4. Guardar rascunho para continuar mais tarde. Rascunhos e os seus ficheiros ainda não publicados são privados.
5. Pré-visualizar e Publicar. Não é necessária aprovação por outro administrador.
6. Ao editar, a versão pública anterior permanece até nova publicação. Um conflito de versão exige recarregar e reconciliar as alterações.
7. Retirar publicação oculta imediatamente o conteúdo. Para voltar a publicar, abrir o editor, conferir e Publicar.

O nome público do autor é independente do administrador registado na auditoria. O texto estruturado não executa HTML.

### Importação pontual de publicações das redes sociais

As publicações novas entram pelo editor, como acima. Excecionalmente, o histórico já publicado pela organização no Facebook e no Instagram pode entrar uma única vez, com as datas originais, através de um manifesto curado. Não há API, sincronização nem importação automática; a regra de não importar mensagens de anunciantes, em Vantagens locais, mantém-se.

- **Curadoria:** só publicações da própria organização, sem partilhas, comentários ou nomes de particulares. Cartazes são transcritos por inteiro no texto. Imagens só com direitos da organização ou autorização do autor; pessoas identificáveis só com autorização registada; material de terceiros é recusado.
- **Ficheiros privados:** o manifesto, as imagens e os ficheiros de recuperação ficam no armazenamento privado da associação, nunca em `static/` nem no Git. A proveniência pública (fontes, sha256 e direitos, sem texto) fica em `docs/evidence/`.
- **Ensaio:** `npm run import:posts -- --manifest <manifesto> [--evidence <prova>]` valida tudo e mostra a base, o armazenamento e o que seria inserido, sem escrever na base nem no armazenamento; `--evidence` só grava a prova de proveniência. Aplicar recusa armazenamento local quando a base é remota ou `S3_BUCKET` está definido.
- **Aplicar:** `npm run import:posts -- --manifest <manifesto> --apply <recuperação nova> --database <base>`. `--database` tem de coincidir com `DATABASE_URL`; o ficheiro de recuperação tem de ser novo e fica privado. Ids existentes são ignorados; um slug usado por outro conteúdo aborta sem alterações. Os itens entram já publicados, porque publicar um rascunho no painel usaria a data do dia. Se a aplicação falhar, nada é publicado e o ficheiro de recuperação regista a base, o armazenamento e os ficheiros órfãos a remover. Se só a escrita do ficheiro de recuperação falhar depois de gravar, os itens ficam publicados e o erro lista os ids e as chaves necessários para os reverter à mão. Depois de uma aplicação falhada com `--evidence`, voltar a gerar a prova com o ensaio.
- **Reverter:** `npm run import:posts -- --restore <recuperação> --database <base>` remove o lote enquanto nada foi editado, só no mesmo servidor e base onde foi aplicado, mantém imagens usadas por outros conteúdos e lista as chaves de ficheiros a apagar manualmente no armazenamento. Depois de uma edição, usar "Retirar publicação".
- **Produção:** aplicar na base local `associacao_launch` antes de exportar os dados iniciais (ver [publicar num alojamento cPanel](#publicar-num-alojamento-cpanel)). Ensaiar antes em `associacao_e2e`. A importação recusa gravar ficheiros neste computador quando a base é remota.

## Páginas, órgãos e documentos

Na secção Páginas, editar apresentação da associação, mensagem do presidente, órgãos sociais ou contactos. A composição dos órgãos tem campos próprios para nome, cargo, órgão e fotografia. Os contactos publicados alimentam a página de contactos e as chamadas públicas de envio de propostas.

Em Documentos, indicar título, resumo, texto, categoria, ano e anexar PDF. A categoria Plano de Atividades aparece também na respetiva página. Para substituir um PDF, editar o documento, remover a referência anterior do rascunho, anexar a nova versão, pré-visualizar e publicar. Os ficheiros antigos não são apagados automaticamente.

A mensagem da direção vem de `presidentMessage` em `src/lib/site.ts`: o seed cria-a uma vez; numa base já existente, as alterações fazem-se no painel.

## Vantagens locais

Criar primeiro o negócio e registar, em campos privados, responsável, número oficial e confirmação da representação/elegibilidade no QuotaGest. Publicar apenas os contactos comerciais escolhidos pelo anunciante. Criar depois a oferta, ligando-a ao negócio e indicando benefício, serviços abrangidos, condições, exclusões, acumulação e datas. Sem fim, a oferta mantém-se até retirada.

Guardar alterações como rascunho não altera a relação pública com o negócio nem a confirmação publicada. Retirar o negócio oculta também as suas ofertas. Reconfirmar a elegibilidade antes de voltar a publicar. Sem sincronização com QuotaGest, cabe à direção suspender negócios cujo responsável deixe de ser elegível.

O estabelecimento confirma o cartão ou número de sócio presencialmente. Não existe diretório público de sócios, validação automática, reserva, pagamento comercial ou comissão. As propostas e alterações chegam por e-mail; a direção usa a sua caixa habitual, sem importação automática de mensagens.

## Candidaturas e pagamento

Desde 2026-11-20, novas inscrições de sócios são feitas no QuotaGest: a página `/aderir` mostra a quota, a joia, a doação opcional e o resumo do pagamento, e o botão "Inscrever-me na associação" abre o endereço definido em `membershipUrl` (`src/lib/association.ts`). O site deixou de receber candidaturas: o pedido `/api/apply` responde 404. O separador Candidaturas do painel continua a tratar as candidaturas que já existem, pelos passos abaixo.

1. As candidaturas existentes chegaram pelo antigo formulário do site, que gerava uma referência e um e-mail de receção. Não havia conta nem consulta pública do pedido.
2. Em Candidaturas, analisar dados; pedir esclarecimentos ou rejeitar com motivo. As correções recebidas por e-mail são registadas no painel, preservando histórico, e-mail e consentimentos originais.
3. Aprovar apenas após indicar datas, número de meses e confirmar o total discriminado: joia de 10 €, quota de 1 €/mês e contribuição adicional. O primeiro período vai do mês seguinte à aprovação até ao fim do ciclo em curso: junho ou dezembro na periodicidade semestral, dezembro na anual, pela hora de Lisboa. Os pagamentos seguintes são em janeiro e julho (semestral) ou em janeiro (anual). O resumo em /aderir mostra esta regra ao candidato a partir do mês em que se candidata. O painel sugere essas datas e o número de meses a partir do mês em que a candidatura é aberta para aprovação; os campos continuam editáveis e é preciso confirmar o período e o total antes de aprovar.
4. O e-mail de aprovação contém IBAN, beneficiário, referência, período e valores. Não há débito automático nem pagamento anterior à aprovação.
5. Receber comprovativo por resposta de e-mail e anexá-lo à candidatura. O carregamento não prova recebimento.
6. Conferir extrato bancário, registar admissão/pagamento no QuotaGest e preencher número oficial e montante recebido. Marcar uma nova confirmação bancária e Concluir admissão.
7. Falhas de e-mail não anulam decisões. Na secção E-mails, repetir envios pendentes. Códigos de login administrativo exigem novo pedido pelo destinatário.

Renovações, recibos e registo de sócios existentes ficam no QuotaGest. Adesões coletivas continuam a ser tratadas diretamente pela direção. Não existe importação CSV de sócios no site. A direção consulta os campos recolhidos no painel de Candidaturas para concluir o registo oficial. Os dados não são enviados nem pré-preenchidos automaticamente no formulário QuotaGest.

## Migração e recuperação

Antes de atualizar, parar escritas, preservar a versão anterior, exportar a base MariaDB (phpMyAdmin → Exportar, ou `mariadb-dump`) e copiar a pasta de ficheiros (`STORAGE_DIR`) com as mesmas chaves. Proteger estes backups como dados pessoais. A chave TOTP e configuração privada exigem cópia separada e protegida.

`npm run db:migrate` aplica as migrações numeradas uma vez, com um bloqueio partilhado com o seed e a importação. O MariaDB confirma cada alteração de esquema de imediato, por isso cada migração é escrita para poder ser repetida sem efeito. `npm run db:seed` prepara conteúdos institucionais e documentos existentes sem substituir edições já guardadas. O esquema MariaDB começa em `0001.sql`; as migrações da antiga instalação PostgreSQL ficam no histórico do Git.

Ao corrigir uma candidatura, o painel envia a revisão originalmente aberta. Se outro administrador a alterar entretanto, a correção é recusada: recarregar e comparar os dados antes de repetir. O primeiro período continua a exigir meses inteiros de 1 a 12 e confirmação manual das datas e montante.

Ensaiar sempre a restauração numa base isolada. O script `scripts/verify-recovery.mjs` recebe `RECOVERY_OUTPUT_DIR`, exporta a base local `associacao_e2e` com `mariadb-dump`, restaura-a numa base temporária `associacao_recovery_*`, compara as contagens e apaga a base temporária; nunca restaura sobre a origem.

Para reverter uma migração, repor **conjuntamente** código anterior e backup anterior, primeiro numa base nova. Reconciliar candidaturas recebidas depois do backup antes de retomar escritas. Um backup da base não substitui a cópia dos ficheiros.

## Publicar num alojamento cPanel

O site corre num alojamento cPanel com "Setup Node.js App" (Passenger) e MariaDB, sem serviços pagos adicionais: base MariaDB, ficheiros privados em disco e e-mail por SMTP de uma caixa do próprio domínio. Sem terminal SSH, os dados iniciais preparam-se no computador e enviam-se para o servidor.

1. **No cPanel:** criar a base e o utilizador MariaDB, a caixa de envio (por exemplo `site@example.org`) e a pasta privada dos ficheiros fora de `public_html` (por exemplo `~/associacao-data/uploads`). Para um ensaio, usar primeiro um subdomínio.
2. **Segredos:** gerar `BETTER_AUTH_SECRET` (32 caracteres ou mais) e `DATA_ENCRYPTION_KEY` (64 hexadecimais) no computador de quem administra e colá-los diretamente nas variáveis da app. Guardar cópia protegida da `DATA_ENCRYPTION_KEY`: sem ela não é possível ler os segredos TOTP.
3. **Dados iniciais, no computador:** numa base local nova `associacao_launch`, com `STORAGE_DIR` numa pasta privada e a `DATA_ENCRYPTION_KEY` de produção, correr `npm run db:migrate`, `npm run db:seed`, a importação de publicações (se aprovada) e `npm run admin`. O URI `otpauth://` aparece só nesse terminal. Depois, `node scripts/export-launch.mjs <pasta privada nova>` gera `launch.sql`, `uploads.zip` e `SHA256SUMS`, fora do repositório.
4. **Código:** `npm run build` no computador e enviar `build/`, `package.json`, `package-lock.json`, `app.cjs`, `scripts/` e `src/lib/server/migrations/` para a pasta da app (Gestor de ficheiros, num zip).
5. **App Node.js:** Node 24, modo de produção, ficheiro de arranque `app.cjs`; "Run NPM Install"; variáveis `DATABASE_URL` (`mysql://utilizador:palavra-passe@localhost:3306/base`), `BETTER_AUTH_URL` e `ORIGIN` (iguais, em HTTPS), `BETTER_AUTH_SECRET`, `DATA_ENCRYPTION_KEY`, `MAIL_FROM`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `STORAGE_DIR` (caminho absoluto), `COMMUNITY_PHOTO_APPROVED=true` e `LAUNCH_APPROVED=true`. O arranque recusa configuração incompleta, armazenamento dentro de `public_html`, `LOCAL_STORAGE_DIR` e `MAIL_TRANSPORT=local`.
6. **Dados:** importar `launch.sql` na base vazia (phpMyAdmin → Importar) e extrair `uploads.zip` em `STORAGE_DIR`. A importação não apaga tabelas: numa base que já tenha dados, falha em vez de as substituir.
7. **Verificar:** páginas públicas, login com código por e-mail e TOTP, uma notícia de teste com fotografias e PDF (retirada no fim), entrega do e-mail e pasta de spam, ficheiros após reiniciar a app, e um backup do cPanel.

Para criar ou recuperar um administrador depois do lançamento, abrir temporariamente "Remote Database Access" só para o IP de quem administra, correr `npm run admin` no computador com a `DATABASE_URL` remota e a mesma `DATA_ENCRYPTION_KEY`, e retirar o acesso remoto a seguir.

Os backups do alojamento (cPanel e Acronis) cobrem a base e a pasta de ficheiros. Confirmar periodicamente que um backup restaura numa base nova.

### Armadilhas encontradas num cPanel com CloudLinux

- **Regras herdadas:** um `.htaccess` sem regras `mod_rewrite` herda as da pasta acima. Se a conta tiver um WordPress, as regras dele mandam todos os endereços, exceto `/`, para um `index.php` inexistente (erro 500). No `.htaccess` da pasta do site, acrescentar regras próprias (`RewriteEngine On`); para redirecionar `www`, outros nomes e `http` para o domínio principal em HTTPS, excluindo `/.well-known/`:

  ```apache
  RewriteEngine On
  RewriteCond %{REQUEST_URI} !^/\.well-known/
  RewriteCond %{HTTP_HOST} !^example\.org$ [NC]
  RewriteRule ^ https://example.org%{REQUEST_URI} [R=301,L]
  RewriteCond %{HTTPS} !=on
  RewriteCond %{HTTP:X-Forwarded-Proto} !=https
  RewriteCond %{REQUEST_URI} !^/\.well-known/
  RewriteRule ^ https://example.org%{REQUEST_URI} [R=301,L]
  ```

- **Segredos no `.htaccess`:** o "Setup Node.js App" escreve todas as variáveis da app, em texto simples, num bloco `SetEnv` desse mesmo `.htaccess`. O servidor não o serve (403), mas não o partilhes, não o copies para fora e edita-o só no bloco que precisas.
- **Cache do nginx:** se o alojamento tiver cache nginx ligada, uma notícia retirada pode continuar visível até uma hora, mesmo para quem tem sessão iniciada. Desligar em cPanel → NGINX Caching (ou limpar a cache depois de cada retirada).
- **Limite de pedidos:** alguns alojamentos respondem 429 a dezenas de pedidos seguidos. Nas verificações automáticas, espaçar os pedidos.
- **IP de quem visita:** atrás do Passenger a app não vê o endereço de quem faz o pedido, por isso os limites de tentativas tratam todos os visitantes anónimos como um só. Quem tem sessão iniciada conta à parte, e um anónimo não consegue bloquear o painel. Para limites por visitante, confirma primeiro que o proxy envia `X-Forwarded-For` com um único endereço: na tabela `rate_limit`, chaves começadas por `no-trusted-ip` indicam que não envia. Só depois define `ADDRESS_HEADER=x-forwarded-for`. Sem esse cabeçalho, a app responde 500 a todos os pedidos que usam o endereço.

## Requisitos de produção

O arranque de produção exige HTTPS, segredos, configuração completa e aprovação de lançamento. Os ficheiros são servidos pela aplicação segundo publicação e permissões, nunca diretamente pelo servidor web. O servidor aceita multipart até `BODY_SIZE_LIMIT=10M`; cada ficheiro tem limite de 8 MB.

Antes de publicar, validar entrega real de e-mail e spam, OTP/TOTP, persistência dos ficheiros após reiniciar, backups e recuperação, textos e documentos, IBAN, direitos das imagens, retenção e política de dados. Conservar o WordPress recuperável e a exportação DNS; os registos de e-mail (MX, `mail`, SPF e DKIM) não mudam.

A direção deve ensaiar uma notícia com duas fotografias e PDF, uma atividade e uma vantagem antes de receber tráfego real. O plano global permanece ativo enquanto estas condições externas estiverem pendentes.

## Utilização após a melhoria de experiência

O endereço administrativo continua a ser `/admin/login`, comunicado diretamente à direção. Não existe ligação pública. Introduzir primeiro o código recebido por e-mail; no dashboard, introduzir o código da aplicação autenticadora. A recuperação do segundo fator é feita por outro administrador, pelo procedimento de acessos deste manual.

No computador, escolher uma secção na coluna lateral. No telemóvel, abrir **Secções**. Pesquisar candidaturas por nome, e-mail ou referência e combinar com o estado. Os detalhes abrem apenas ao selecionar uma candidatura. Pesquisa e filtros não são guardados no navegador nem enviados no URL. Nos conteúdos, escolher Rascunho, Publicado ou Retirado; “versão anterior continua pública” significa que o rascunho ainda não substituiu a publicação.

Ao editar, **Guardar rascunho** regressa à secção de origem. Sair, seguir uma ligação ou terminar sessão com alterações pendentes apresenta **Continuar a editar**, **Descartar alterações** e **Guardar rascunho e sair**. Uma falha mantém o editor e o texto. Um conflito exige comparar a versão mais recente antes de repetir; não sobrescreve automaticamente. Ao fechar ou recarregar surge o aviso nativo do navegador. Não há gravação automática nem recuperação prometida após falha do navegador.

Para cada PDF, preencher **Nome público do PDF**; se ficar vazio, o site usa o título do conteúdo, com numeração distinta para vários anexos. As atividades mostram data inicial, intervalo e hora apenas quando definidos. A data de publicação aparece separada. Os erros de gravação surgem num resumo focável e, quando identificável, junto do campo.

A candidatura apresenta identificação, contribuição, contactos/morada e preferências para revisão. Os botões Editar preservam os valores e consentimentos. O e-mail é revisto junto dos restantes contactos, sem confirmação por código. Isto não altera o período inicial, pagamento após aprovação ou registo oficial no QuotaGest.

### Notas editoriais internas transferidas do site

Continuam pendentes a validação da composição dos órgãos sociais transcrita do site anterior e a política de privacidade completa (prazos de conservação, bases de tratamento, prestadores e exercício de direitos). Retirar notas internas do público não aprova estes conteúdos e não desbloqueia o lançamento. Não foram inventados descontos, pessoas ou condições legais.
