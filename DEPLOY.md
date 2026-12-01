# Deploy no Render — administração OWNER/ADMIN

## Antes de publicar

1. Confira o projeto ativo no Supabase, em **Connect → Session pooler**.
2. Execute o procedimento `api/sql/admin-roles.sql` no SQL Editor. Ele preserva
   as contas e hashes. Se houver mais de uma conta e nenhum OWNER, preencha
   `app.owner_id` com o ID do proprietário existente antes de executar.
3. Configure as variáveis e execute `npm run db:check --prefix api`.
4. Publique esta versão somente após confirmar a coluna `role` e um único OWNER.

A mudança do banco não roda automaticamente no build ou na inicialização.
Não há cadastro público nem rota para alterar papéis. O endpoint de cadastro é
`POST /admin/admins`, exclusivo de OWNER. Os demais administradores recebem 403.

## Configuração do serviço

Use um **Web Service Node**, com a raiz do repositório como Root Directory
(campo vazio). O projeto usa Node 22 em `.node-version`.

**Build Command:**

```sh
npm ci --prefix api && npm ci --prefix frontend/vitrine --include=dev && npm run build --prefix frontend/vitrine && npm test --prefix api && npm test --prefix frontend/vitrine
```

**Start Command:**

```sh
npm start --prefix api
```

**Health Check Path:** `/health`.

O Express escuta em `0.0.0.0` e usa `process.env.PORT`; o Render fornece essa
variável. Ele entrega Home, API, assets e páginas React. Não execute Vite ou
`vite preview` em produção. O frontend precisa do build e da pré-renderização.

Mantenha `frontend/vitrine/dist-ssr`, além de `dist` e `api/public`, no deploy.
Desde a revisão de SEO, Express reutiliza esse bundle para entregar vitrine e
produto com conteúdo atual no HTML. As dependências de produção do frontend
também precisam permanecer instaladas. Home continua estática; admin continua
no cliente. Os comandos acima já geram os artefatos necessários.

## Variáveis e certificado

Configure em **Environment**:

- `NODE_ENV`: modo de produção.
- `DATABASE_URL`: URL PostgreSQL do Session pooler, copiada de Connect. Codifique
  caracteres reservados da senha na URL. Nunca coloque esse valor em `VITE_*`.
- `DB_SSL_CA_PATH`: caminho do certificado CA montado como Secret File.
- `JWT_SECRET`: segredo aleatório forte, com pelo menos 32 caracteres.
- `JWT_EXPIRES_IN`: duração da sessão; o padrão é uma hora.
- `SUPABASE_URL` e `SUPABASE_SECRET_KEY`: configuração do Storage, somente no
  backend. Instalações antigas podem usar `SUPABASE_SERVICE_ROLE_KEY` em vez
  da chave secreta; não é necessário trocar uma configuração funcional.
- `SUPABASE_STORAGE_BUCKET`: padrão `product-images`; confira o bucket existente.

`DATABASE_URL` tem precedência. Se ela estiver ausente ou vazia, a configuração
anterior com `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER` e `DB_PASSWORD` continua
aceita. Não é necessário apagar as variáveis antigas de um serviço existente.

Em **Environment → Secret Files**, cadastre `prod-ca-2021.crt` com o certificado
CA do Supabase. Configure `DB_SSL_CA_PATH=/etc/secrets/prod-ca-2021.crt`.
Não desative a validação TLS. A URL não deve conter parâmetros como `ssl=false`,
`sslmode=disable`, `sslcert` ou `sslrootcert`; a aplicação controla SSL pela CA.

Variáveis opcionais do frontend: `VITE_SITE_URL`, `VITE_WHATSAPP_NUMBER`.
`RENDER_EXTERNAL_URL` é usada automaticamente como origem pública do SEO quando
`VITE_SITE_URL` não foi definida. Ao alterar variáveis `VITE_*`, refaça o build.
`VITE_API_TARGET` pertence somente ao desenvolvimento.

O pool `pg` limita cada processo a cinco conexões, com timeouts e encerramento
em SIGINT/SIGTERM. O Session pooler na porta 5432 é compatível com um backend
persistente que precisa conectar por IPv4. Consulte os limites do projeto ao
adicionar réplicas do serviço.

`render.yaml` registra essa configuração. Em serviços existentes, confira
manualmente Settings e Environment: editar o YAML não garante que o painel
seja atualizado se o serviço não for gerenciado por Blueprint.

## Verificação no painel e no navegador

1. Em **Settings**, confira Root Directory, Build Command, Start Command e
   Health Check Path. Em **Environment**, confira as variáveis e o Secret File.
2. Depois de aplicar o SQL e configurar a conexão, execute **Manual Deploy →
   Deploy latest commit** (ou reconstrua após alterações nas variáveis).
3. Nos logs de build, procure a geração do HTML e os testes sem falhas.
4. Nos logs de execução, procure `Banco conectado. Servidor ligado na porta ...!`.
   Esse log só aparece após `SELECT 1`. Confirme o status **Live**.
5. Acesse `https://SEU-SERVICO.onrender.com/health`: deve retornar HTTP 200 e
   `{"status":"ok","database":"connected"}`. HTTP 503 significa indisponibilidade
   do banco. A resposta não mostra credenciais nem dados dos administradores.
6. Acesse `/`, `/vitrine`, `/product/ID_EXISTENTE`, `/login` e `/admin`, usando
   o ID numérico de um produto retornado por `/products`.
   Atualize cada página diretamente. `/admin/me` sem token deve retornar 401.
7. Entre com a conta existente do proprietário e clique em **Cadastrar novo administrador**.
   A página `/admin/new` deve abrir; confira também seu acesso direto e atualização.
   Cadastre somente um administrador real necessário à loja; não crie contas
   descartáveis de produção. Ao entrar como ADMIN, o formulário não deve aparecer
   e `POST /admin/admins` com seu token deve retornar 403.
8. Confirme `/sitemap.xml` com a origem pública e a ausência de admin/login.

`/health` confirma conexão, mas não substitui a verificação da tabela e dos
papéis. Se o plano disponibilizar Shell, rode `npm run db:check --prefix api`;
caso contrário, confirme o SQL no Supabase e o login no serviço publicado.

## Falhas e logs

- Erro de tenant/user no pooler: confira se o projeto está ativo e copie novamente
  host, porta e usuário de **Connect → Session pooler**. Não monte o host por conta
  própria. Confira o sufixo do projeto no usuário sem compartilhar credenciais.
- `28P01`: confira usuário/senha do PostgreSQL.
- `CONFIGURATION_ERROR`: confira variáveis obrigatórias e o caminho da CA.
- Erros TLS: confira o certificado; não use `rejectUnauthorized: false`.
- Timeout: confira disponibilidade do projeto e restrições de rede.
- `42703` no login: confira a aplicação do SQL que adiciona `role`.

No Supabase, confira os logs do PostgreSQL/pooler no horário da falha e os
Security Advisors. Confirme que `public.admins` continua protegida por RLS e
sem políticas públicas que exponham contas. JWT e papéis desta aplicação são
implementados na API Node, não no Supabase Auth.

## Resultado desta validação

- Build React e lint passaram; testes da API e do formulário passaram.
- O SQL e o fluxo completo foram validados com PostgreSQL local, TLS e Express
  em produção, incluindo o processo real `server.js`, sem Vite.
- Após reativar o projeto Supabase, a conexão TLS e a leitura da tabela passaram.
  O SQL de papéis foi aplicado: há exatamente um OWNER e o índice único está válido.
  A conta existente manteve id, username, hash e data. RLS está habilitada, sem políticas.
  `/health` retornou 200; login inválido e acessos anônimos retornaram 401.
  Com JWT temporário de teste, `/admin/me` retornou OWNER e cadastro duplicado retornou
  409. Nenhuma conta de teste foi criada. O login válido com senha real deve ser
  conferido pelo proprietário, pois a senha atual não estava disponível localmente.
- Não havia URL pública nem credenciais Render disponíveis no ambiente. Não foi
  testada a rede do Render nem declarado que o serviço publicado está saudável.
- O registro acima corresponde à etapa de autenticação. O CRUD e o catálogo
  público dinâmico foram implementados posteriormente. Confira o
  [README do frontend](frontend/vitrine/README.md) e a
  [preparação de produtos e Storage](api/PRODUCTS_API.md) antes de publicar.
  O Blueprint agora declara URL, chave secreta e bucket do Storage. Em serviços
  existentes confira as variáveis manualmente. Nenhum bucket é criado pelo build.
  Alterações de produtos aparecem em novas consultas, sem deploy.

Antes da publicação definitiva, configure o domínio real em `VITE_SITE_URL` (ou
confira `RENDER_EXTERNAL_URL`), o número real em `VITE_WHATSAPP_NUMBER` e refaça
o build. Confira HTML de `/vitrine` e `/product/:id` com JavaScript desabilitado,
canonical/OG sem localhost, JSON-LD, sitemap e `noindex` de login/admin.
O código foi validado localmente; isso não comprova rede, TLS, bucket ou saúde do
serviço publicado. Confira uploads com um produto real autorizado e o contato
da loja antes de divulgar. A ferramenta opcional `npm run test:browser --prefix api`
usa exclusivamente dados em memória e não precisa ser executada no Render.

Referências oficiais: [conexão Supabase](https://supabase.com/docs/guides/database/connecting-to-postgres),
[SSL no pg](https://node-postgres.com/features/ssl),
[deploy Express no Render](https://render.com/docs/deploy-node-express-app).
