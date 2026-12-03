# API — Papelaria Itapira

## Banco de dados

O Express acessa o PostgreSQL do Supabase usando `pg`. O frontend deve acessar apenas a API Node.

1. Instale as dependências na pasta `api` com `npm ci`.
2. Se ainda não existir `.env`, copie `.env.example` para `.env` e preencha os parâmetros do Session pooler disponíveis em **Connect** no Supabase. Preserve um `.env` existente.
3. Prefira `DATABASE_URL` com a URL PostgreSQL do **Session pooler**, disponível em **Connect**. Ela tem precedência sobre as variáveis `DB_*`. Caracteres reservados na senha devem ser codificados na URL. A configuração antiga com `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER` e `DB_PASSWORD` continua aceita quando `DATABASE_URL` está vazia. Não use a senha do administrador como senha do banco.
4. Baixe o certificado em **Database → Settings → SSL Configuration**. Salve como `prod-ca-2021.crt` na raiz do projeto ou configure `DB_SSL_CA_PATH`. Caminhos relativos são resolvidos a partir de `api`, independentemente do diretório de execução.
5. Aplique o procedimento de papéis descrito abaixo antes de iniciar esta versão. Execute `npm run db:check`: faz `SELECT 1`, lê `id`/`role` de uma conta e verifica que há exatamente um OWNER, sem imprimir identificadores ou secrets.
6. Execute `npm run dev` para desenvolvimento ou `npm start` para execução normal.

O servidor só começa a atender após confirmar a conexão. O pool usa até cinco conexões, com limites de espera e encerramento em SIGINT/SIGTERM. O teste não cria tabelas nem modifica dados. Inclua o certificado no ambiente de publicação; não desative a validação TLS.

Erros comuns: `28P01` indica falha de autenticação; `SELF_SIGNED_CERT_IN_CHAIN` indica uma cadeia de certificados não confiável; `ENOENT` pode indicar um arquivo ausente. Confira as variáveis e o certificado sem publicar a senha.

## Estrutura observada

- `admins`: `id` (integer, chave primária com sequência), `username` (varchar(50), NOT NULL, UNIQUE), `password_hash` (text, NOT NULL), `created_at` (timestamp, padrão CURRENT_TIMESTAMP) e `role` (`OWNER` ou `ADMIN`, NOT NULL, padrão `ADMIN`). Estrutura conferida no Supabase após aplicar o SQL de papéis.
- `products`: `id`, `name`, `description`, `price`, `image`, `created_at`, `updated_at`.

## Login do administrador

O login usa a tabela `public.admins`, bcrypt e JWT emitido pela API Node. O campo
`password_hash` deve conter um hash bcrypt da senha. Não há cadastro público de administradores.

Configure `JWT_SECRET` com um segredo aleatório de pelo menos 32 caracteres e
`JWT_EXPIRES_IN=1h`. Para gerar um segredo, execute:

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

`JWT_EXPIRES_IN` aceita duração com unidade (`1h`, `30m`) ou segundos inteiros (`3600`).
A variável antiga `JWT_EXPIRES` continua sendo aceita quando `JWT_EXPIRES_IN` não existe;
sem ambas, a duração padrão é uma hora. O `.env` existente foi preservado.
O servidor valida essa configuração antes de começar a atender.

Inicie com `npm start` ou `npm run dev` dentro de `api`. O ponto de entrada é
`server.js`; `app.js` exporta o Express para permitir os testes sem iniciar outro servidor.

Envie `POST /auth/login` com `Content-Type: application/json`:

```json
{
  "username": "seu-usuario",
  "password": "sua-senha"
}
```

A resposta de sucesso é `200` com `{ "message": "Login realizado com sucesso", "token": "..." }`.
O username é aparado; a senha é comparada exatamente como recebida. A API rejeita
senhas maiores que 72 bytes para evitar o truncamento do bcrypt.

Para consultar o administrador autenticado, envie `GET /admin/me` com o cabeçalho:

```http
Authorization: Bearer <token recebido no login>
```

A resposta contém somente `{ "admin": { "id": 1, "username": "seu-usuario", "role": "OWNER" } }`
(o tipo de `id` acompanha o banco). Os endpoints da API sob `/admin` passam pelo middleware,
incluindo o roteador de produtos em `/admin/products`, ainda sem endpoints de CRUD.
O middleware valida assinatura HS256, emissor, destinatário, expiração e papel de
administrador, além de confirmar que o cadastro ainda existe no banco. O papel atual
é consultado no banco a cada requisição. Um JWT antigo com OWNER não mantém esse
privilégio se o cadastro passar a ADMIN. Tokens legados com `role: "admin"` continuam
válidos até expirarem, mas também dependem do papel atual do banco. O HTML público
de `/admin` contém apenas a interface inicial de verificação de sessão.

- `400`: campos inválidos ou JSON malformado.
- `401`: credenciais incorretas ou token ausente, inválido ou expirado.
- `403`: administrador autenticado sem permissão OWNER para cadastrar contas.
- `413`: corpo da requisição acima de 16 KB.
- `500`: erro interno, sem detalhes do banco na resposta.

O token não contém senha nem hash. Após expirar, é necessário fazer login novamente.
O logout do cliente consiste em descartar o token; uma cópia continua válida até
expirar, salvo remoção do administrador ou troca do segredo. A autenticação implementada
é da API; a interface visual em `/login` consome esses endpoints.

## Cadastro de administradores

O painel `/admin` oferece ao OWNER o botão **Cadastrar novo administrador**, que
navega pelo React Router para `/admin/new`. Essa página exclusiva de OWNER contém
o formulário e um link para voltar ao dashboard. ADMIN é redirecionado ao painel;
visitantes sem sessão são encaminhados ao login. O formulário envia
`POST /admin/admins` com `Authorization: Bearer <token>` e JSON contendo somente
`username` e `password`. A confirmação de senha existe apenas no frontend.
O middleware JWT e `requireOwner` protegem a operação antes do controller; não há
rota pública de cadastro. A conta recém-criada sempre recebe `ADMIN`, pode fazer
login, mas não pode cadastrar outras contas. Um `role` enviado pelo cliente não
altera o papel gravado: o SQL insere explicitamente `ADMIN`. O formulário não é
renderizado para ADMIN e é desabilitado se a API retornar 403.

- Username: espaços nas extremidades são removidos; de 3 a 50 caracteres ASCII,
  começando com letra ou número, permitindo também ponto, hífen e sublinhado.
  Maiúsculas e minúsculas continuam distintas, como no login e no UNIQUE existentes.
- Senha: pelo menos 8 caracteres Unicode e no máximo 72 bytes UTF-8; não pode
  conter apenas espaços. Não é aparada nem normalizada. Não há regra de composição.
- A API gera bcrypt com custo 10, usando o padrão já adotado no projeto.
- Sucesso: `201`, com `{ "admin": { "id": 2, "username": "novo.admin", "role": "ADMIN", "created_at": "..." } }`.
- Erros: `400` para dados inválidos, `401` para autenticação inválida, `403` para ADMIN, `409` para
  username duplicado e `500` para falha inesperada, sem detalhes internos.

O model usa parâmetros e `ON CONFLICT (username) DO NOTHING`, protegendo também
contra cadastros simultâneos após a verificação prévia. A resposta não contém
senha, hash ou novo token; a sessão de quem cadastrou permanece a mesma.
No formulário, senhas não são armazenadas em estado React nem no armazenamento
do navegador; os campos de senha são limpos após cada tentativa enviada à API.

A inspeção do Supabase confirmou `admins_username_key` (`UNIQUE (username)`) e
RLS habilitada sem políticas públicas. Não foi adicionado e-mail: username
continua sendo o identificador único, conforme o modelo existente.

## Preparação do OWNER existente

Execute [sql/admin-roles.sql](sql/admin-roles.sql) no SQL Editor do Supabase antes
de publicar esta API. O procedimento é transacional, adiciona `role`, restringe
os valores e cria um índice único parcial que impede dois OWNERs.

- Com exatamente uma conta, ela vira OWNER sem alterar id, username, hash ou data.
- Com várias contas e nenhum OWNER, escolha explicitamente o proprietário e
  preencha a linha comentada `SET LOCAL app.owner_id` com seu ID antes de executar.
  Sem essa escolha, o procedimento aborta, sem promover alguém arbitrariamente.
- Se já há um OWNER, ele é preservado. As outras contas ficam como ADMIN.
- Não há endpoint de alteração de papéis nem de exclusão do OWNER. O índice
  garante no máximo um OWNER; o procedimento exige um, e o cadastro não pode removê-lo.
- Não execute esse SQL automaticamente no start/build. Aplique-o de maneira
  controlada, confirme `npm run db:check` e depois publique o código.

Após a reativação do projeto, o SQL foi aplicado no Supabase em transação. A conta
existente tornou-se OWNER, preservando id, username, hash e data de criação.
`db:check` confirmou conexão TLS, leitura da tabela e exatamente um OWNER.
A autorização foi verificada com JWT temporário de teste e a duplicidade retornou
409, sem criar contas. O login válido com a senha real ainda precisa de teste pelo
proprietário: a senha atual não estava disponível nas credenciais locais.

Para uma instalação sem administradores, gere o hash com
`node utils/generatePassword.js`, definindo `GENERATED_PASSWORD` apenas no ambiente
local, e insira manualmente o primeiro registro com username e hash pelo acesso
controlado ao banco. Omita id e created_at para usar os padrões do banco. Não
grave a senha em SQL ou no repositório. Nas instalações que já possuem uma conta,
preserve-a, aplique o procedimento de OWNER e use seu painel para os próximos cadastros.

## Saúde e produção

`GET /health` executa `SELECT 1` e retorna 200 com
`{"status":"ok","database":"connected"}` ou 503 com
`{"status":"error","database":"unavailable"}`. Não inclui detalhes internos
e usa `Cache-Control: no-store`. Esse endpoint confirma conectividade, não o
esquema de admins; use `npm run db:check` para verificar tabela e OWNER.

O pool limita-se a cinco conexões por processo, usa timeouts e valida o certificado
TLS. Parâmetros da URL não podem desativar SSL nem substituir `DB_SSL_CA_PATH`.
Use o Session pooler na porta 5432 para o backend persistente no Render.

## Rotas inexistentes e erros 404

As rotas React conhecidas são servidas pelo Express e podem ser abertas diretamente.
Uma navegação HTML (`GET`/`HEAD` com `Accept: text/html`) para uma rota pública
desconhecida recebe `frontend/vitrine/dist/pages/404.html` com HTTP 404, `noindex`
e links para a home e a vitrine. `/product/:id` inválido ou inexistente usa essa
mesma página e status.

O frontend e a API são same-origin em produção; no desenvolvimento, o Vite usa
proxy para o Express. Por isso, a API não habilita CORS global. O cabeçalho padrão
`X-Powered-By` do Express também está desativado.

O fallback não atende `/auth`, `/admin`, `/products`, `/health`, caminhos de assets
(`/assets`, `/app-assets`, `/css`, `/fonts`, `/js`) nem URLs com extensão. Rotas
inexistentes nesses espaços retornam HTTP 404 JSON `{ "error": "Recurso não encontrado" }`.
Rotas administrativas existentes exigem token e retornam 401 quando ele falta;
uma rota inexistente, inclusive sob `/admin`, continua sendo 404.
IDs malformados na API de produtos retornam 400 e produtos inexistentes retornam
404 JSON. Assim, uma imagem, script ou endpoint ausente nunca recebe o app shell.

## Testes

Execute primeiro `npm run build` em `frontend/vitrine`, depois `npm test` em `api`.
Os testes de páginas exigem o HTML gerado e também verificam SEO, 404 e redirecionamentos.
Os testes usam HTTP local, bcrypt e JWT reais, substituindo somente
as consultas ao banco, sem depender das credenciais do Supabase. Cobrem login, validação
de entrada, consultas parametrizadas, acesso protegido, tokens inválidos e falhas do banco.
Também verificam cadastro por OWNER, ADMIN recebendo 403, papel atual prevalecendo
sobre JWT antigo, health check e configuração de DATABASE_URL/SSL, bloqueio sem JWT, ausência de cadastro
público, limites de username/senha, duplicidade e concorrência, persistência de
hash bcrypt, respostas seguras e login das contas nova e original. O banco é
simulado em memória; esses testes não criam contas no banco real.

Execute também `npm test --prefix frontend/vitrine` a partir da raiz: renderiza
o painel e verifica a ausência do formulário para ADMIN, sem dependências extras.

`npm run test:integration` em `api` é uma validação opcional com PostgreSQL local
real, TLS e `server.js` em `NODE_ENV=production`. Exige banco vazio chamado
`admin_validation` em localhost, `LOCAL_TEST_DATABASE_URL` e `LOCAL_TEST_CA_PATH`.
Não lê `.env` para escolher o banco de teste, recusa hosts remotos e remove a tabela
que criou ao terminar. Valida o SQL, preservação da conta original, unicidade de
OWNER, páginas, login, cadastro, hash, duplicidade e 401/403. Nunca aponte esse
comando para o banco da aplicação. As senhas de teste são aleatórias em memória.

Referências: [conexão PostgreSQL no Supabase](https://supabase.com/docs/guides/database/connecting-to-postgres)
e [assinatura e verificação com jsonwebtoken](https://github.com/auth0/node-jsonwebtoken#readme).
# CRUD de produtos

Consulte [PRODUCTS_API.md](PRODUCTS_API.md) para endpoints, corpos das requisições,
migration segura, configuração do Supabase Storage, tratamento de imagens e testes.
Esta etapa não altera a interface React.
