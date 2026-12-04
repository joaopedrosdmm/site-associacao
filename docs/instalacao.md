# Instalar e experimentar o site

Este percurso cria uma instalação local com conteúdos fictícios. Não envia mensagens, não cobra pagamentos e não cria automaticamente uma conta administrativa. Usa uma base nova, sem dados de sócios.

## 1. Obter o projeto e as ferramentas

Instala Git, Node.js 24 e MariaDB 11.4. Se usares Miniconda, `conda env create -f environment.yml` cria o ambiente `associacao` com o Node.js; `conda activate associacao` ativa-o. Se já existir, basta ativá-lo. O ambiente fica nos diretórios geridos pelo Conda, não dentro do repositório. O conda-forge não tem servidor MariaDB: em macOS usa `brew install mariadb@11.4` e em Linux o pacote da distribuição ou do repositório oficial MariaDB.

Estes comandos descarregam o código, entram na pasta e instalam as versões exatas das dependências. Enquanto o repositório for privado, precisas de acesso autorizado no GitHub.

```sh
git clone https://github.com/joaopedrosdmm/site-associacao.git
cd site-associacao
npm ci
```

## 2. Criar a configuração privada

Este comando cria `.env` com dois segredos aleatórios próprios e permissões de leitura/escrita apenas para o utilizador em sistemas Unix. Se o ficheiro já existir, preserva-o integralmente, incluindo os segredos.

```sh
npm run setup:local
```

Revê `DATABASE_URL` em `.env`: deve apontar para a tua base. O exemplo usa `mysql://associacao:palavra-passe-local@127.0.0.1:33069/associacao`. `.env` e `.local` são ignorados pelo Git. Não copies os segredos de outra instalação nem partilhes este ficheiro.

## 3. Preparar uma base MariaDB vazia

Se já tiveres um servidor, cria uma base nova e um utilizador próprio e ajusta a ligação em `.env`. Para um servidor local de desenvolvimento em macOS, as linhas seguintes criam a pasta privada, inicializam o MariaDB, arrancam-no na porta 33069 só em `127.0.0.1` e criam a base `associacao` e o utilizador `associacao`. Em Linux, os executáveis podem estar no `PATH` sem o prefixo do Homebrew. Executa `mariadb-install-db` apenas numa pasta nova; não o repitas sobre uma base existente.

```sh
export PATH="$(brew --prefix mariadb@11.4)/bin:$PATH"
mkdir -p .local
mariadb-install-db --datadir="$PWD/.local/mariadb" --auth-root-authentication-method=normal --skip-test-db
mariadbd --no-defaults --datadir="$PWD/.local/mariadb" --port=33069 --bind-address=127.0.0.1 --socket="$PWD/.local/mariadb.sock" --character-set-server=utf8mb4 --collation-server=utf8mb4_uca1400_ai_ci --log-error="$PWD/.local/mariadb.log" &
mariadb --socket=.local/mariadb.sock -uroot -e "CREATE DATABASE associacao; CREATE USER 'associacao'@'127.0.0.1' IDENTIFIED BY 'palavra-passe-local'; GRANT ALL ON \`associacao\\_%\`.* TO 'associacao'@'127.0.0.1'; GRANT ALL ON associacao.* TO 'associacao'@'127.0.0.1';"
```

O `root` local entra sem palavra-passe pelo socket da pasta do projeto: serve só para esta experiência. O servidor fica limitado a `127.0.0.1`. Não uses esta configuração em produção nem num computador partilhado. Em Windows, usa um servidor MariaDB configurado para o teu sistema e adapta `DATABASE_URL`; este percurso não foi verificado em Windows.

## 4. Criar os conteúdos e abrir o site

As migrações criam e atualizam o esquema. O seed publica cinco conteúdos fictícios, numa transação, apenas se a tabela de conteúdos estiver vazia. A segunda execução recusa alterar a base; não apaga nem substitui edições.

```sh
npm run db:migrate
npm run db:seed:demo
npm run dev
```

Abre [http://localhost:5173](http://localhost:5173). Mantém `MAIL_TRANSPORT=local` e `LOCAL_STORAGE_DIR=.local/uploads` para experimentar sem serviços externos. Documentação e vantagens podem estar vazias: é o estado esperado até publicares os primeiros conteúdos.

Antes de partilhar o site, segue o [guia de personalização](personalizacao.md). O seed não altera a identidade pública em `association.ts`.

## 5. Criar o primeiro administrador

Este comando cria ou atualiza **apenas** o administrador indicado. Substitui endereço e nome pelos teus dados. Uma nova execução para o mesmo endereço roda o segredo da aplicação autenticadora e termina as sessões anteriores.

```sh
npm run admin -- administrador@example.org 'Administrador da associação'
```

Importa o URI `otpauth://` apresentado numa aplicação autenticadora. É um segredo de acesso: não o guardes em commits, capturas, issues ou logs partilhados. Não há administrador nem palavra-passe pré-definidos no repositório.

Abre [http://localhost:5173/admin/login](http://localhost:5173/admin/login), pede o código para o endereço criado e confirma-o. No modo local, o código fica na tabela privada `outbox`, sem envio real. Usa um cliente MariaDB privado ou o comando seguinte para consultar a mensagem mais recente desse administrador; substitui o endereço do exemplo. Esta consulta é exclusivamente para o ambiente local, nunca para um endpoint público.

```sh
mariadb --socket=.local/mariadb.sock -uroot associacao -e "SELECT body FROM outbox WHERE recipient = 'administrador@example.org' ORDER BY created_at DESC LIMIT 1;"
```

Introduz depois o código atual da aplicação autenticadora. Em produção, o servidor SMTP configurado envia o primeiro código por e-mail e o seu corpo não fica guardado na `outbox`.

## Verificar alterações

Cria uma **base de teste separada** chamada `associacao_e2e`. Os testes de integração e navegador recusam bases com outro nome. Estas linhas preparam as migrações e os conteúdos iniciais esperados pelos testes; são fixtures, não a base de desenvolvimento.

```sh
mariadb --socket=.local/mariadb.sock -uroot -e "CREATE DATABASE associacao_e2e;"
DATABASE_URL=mysql://associacao:palavra-passe-local@127.0.0.1:33069/associacao_e2e npm run db:migrate
DATABASE_URL=mysql://associacao:palavra-passe-local@127.0.0.1:33069/associacao_e2e npm run db:seed
```

Estas verificações analisam tipos, lint, regras/transações, percursos de navegador e compilação. Chromium é necessário apenas na primeira execução. O navegador usa um servidor separado na porta 5174; deve terminar antes do build, pois ambos usam ficheiros gerados pelo SvelteKit.

```sh
npm run check
npm run lint
DATABASE_URL=mysql://associacao:palavra-passe-local@127.0.0.1:33069/associacao_e2e npm test
npx playwright install chromium
DATABASE_URL=mysql://associacao:palavra-passe-local@127.0.0.1:33069/associacao_e2e npm run test:e2e
npm run build
```

## Parar e retomar

Para parar o site, usa `Ctrl+C`. Se usaste o servidor acima, `mariadb-admin --socket=.local/mariadb.sock -uroot shutdown` termina o MariaDB sem apagar dados. Para retomar, usa novamente a linha `mariadbd ... &` do passo 3 e `npm run dev`; não repitas `mariadb-install-db`, a criação da base ou o seed.

Se houver “connection refused”, confirma que o MariaDB arrancou e que a porta coincide com `.env`. Se 5173 estiver ocupada, termina o processo anterior ou adapta `BETTER_AUTH_URL` à porta utilizada. O login precisa sempre da mesma origem: não alternes entre `localhost` e `127.0.0.1` durante a sessão.

Para produção, lê [operação](operations.md) e [personalização](personalizacao.md#antes-de-recolher-dados-reais). A publicação num alojamento cPanel está em [operação](operations.md#publicar-num-alojamento-cpanel).
