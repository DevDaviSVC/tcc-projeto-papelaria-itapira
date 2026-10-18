# API — Papelaria Itapira

## Banco de dados

O Express acessa o PostgreSQL do Supabase usando `pg`. O frontend deve acessar apenas a API Node.

1. Instale as dependências na pasta `api` com `npm ci`.
2. Se ainda não existir `.env`, copie `.env.example` para `.env` e preencha os parâmetros do Session pooler disponíveis em **Connect** no Supabase. Preserve um `.env` existente.
3. Use a senha do banco em `DB_PASSWORD`, entre aspas. Não use o hash de senha do administrador.
4. Baixe o certificado em **Database → Settings → SSL Configuration**. Salve como `prod-ca-2021.crt` na raiz do projeto ou configure `DB_SSL_CA_PATH`. Caminhos relativos são resolvidos a partir de `api`, independentemente do diretório de execução.
5. Execute `npm run db:check`. O comando executa somente `SELECT 1`, valida o certificado TLS e encerra a conexão.
6. Execute `npm run dev` para desenvolvimento ou `npm start` para execução normal.

O servidor só começa a atender após confirmar a conexão. O pool usa até cinco conexões, com limites de espera e encerramento em SIGINT/SIGTERM. O teste não cria tabelas nem modifica dados. Inclua o certificado no ambiente de publicação; não desative a validação TLS.

Erros comuns: `28P01` indica falha de autenticação; `SELF_SIGNED_CERT_IN_CHAIN` indica uma cadeia de certificados não confiável; `ENOENT` pode indicar um arquivo ausente. Confira as variáveis e o certificado sem publicar a senha.

## Estrutura observada

- `admins`: `id` (integer, chave primária com sequência), `username` (varchar(50), NOT NULL, UNIQUE), `password_hash` (text, NOT NULL), `created_at` (timestamp, padrão CURRENT_TIMESTAMP).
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

A resposta contém somente `{ "admin": { "id": 1, "username": "seu-usuario" } }`
(o tipo de `id` acompanha o banco). Todas as rotas sob `/admin` passam pelo middleware,
incluindo o roteador de produtos em `/admin/products`, ainda sem endpoints de CRUD.
O middleware valida assinatura HS256, emissor, destinatário, expiração e papel de
administrador, além de confirmar que o cadastro ainda existe no banco.

- `400`: campos inválidos ou JSON malformado.
- `401`: credenciais incorretas ou token ausente, inválido ou expirado.
- `413`: corpo da requisição acima de 16 KB.
- `500`: erro interno, sem detalhes do banco na resposta.

O token não contém senha nem hash. Após expirar, é necessário fazer login novamente.
O logout do cliente consiste em descartar o token; uma cópia continua válida até
expirar, salvo remoção do administrador ou troca do segredo. A autenticação implementada
é da API; a interface visual em `/login` consome esses endpoints.

## Cadastro de administradores

O painel `/admin` oferece o formulário **Cadastrar administrador**. Ele envia
`POST /admin/admins` com `Authorization: Bearer <token>` e JSON contendo somente
`username` e `password`. A confirmação de senha existe apenas no frontend.
O middleware JWT existente protege a operação antes do controller; não há rota
pública de cadastro. A conta recém-criada pode fazer login e cadastrar outras contas.

- Username: espaços nas extremidades são removidos; de 3 a 50 caracteres ASCII,
  começando com letra ou número, permitindo também ponto, hífen e sublinhado.
  Maiúsculas e minúsculas continuam distintas, como no login e no UNIQUE existentes.
- Senha: pelo menos 8 caracteres Unicode e no máximo 72 bytes UTF-8; não pode
  conter apenas espaços. Não é aparada nem normalizada. Não há regra de composição.
- A API gera bcrypt com custo 10, usando o padrão já adotado no projeto.
- Sucesso: `201`, com `{ "admin": { "id": 2, "username": "novo.admin", "created_at": "..." } }`.
- Erros: `400` para dados inválidos, `401` para autenticação inválida, `409` para
  username duplicado e `500` para falha inesperada, sem detalhes internos.

O model usa parâmetros e `ON CONFLICT (username) DO NOTHING`, protegendo também
contra cadastros simultâneos após a verificação prévia. A resposta não contém
senha, hash ou novo token; a sessão de quem cadastrou permanece a mesma.
No formulário, senhas não são armazenadas em estado React nem no armazenamento
do navegador; os campos de senha são limpos após cada tentativa enviada à API.

A inspeção do banco em 25/09/2026 confirmou a restrição `admins_username_key`
(`UNIQUE (username)`), a estrutura acima e RLS habilitada sem políticas públicas.
Nenhuma alteração SQL ou migração foi necessária. Não foi adicionado nome ou
e-mail, pois username já identifica a conta e atende ao escopo.

Para uma instalação sem administradores, gere o hash com
`node utils/generatePassword.js`, definindo `GENERATED_PASSWORD` apenas no ambiente
local, e insira manualmente o primeiro registro com username e hash pelo acesso
controlado ao banco. Omita id e created_at para usar os padrões do banco. Não
grave a senha em SQL ou no repositório. Nas instalações que já possuem uma conta,
preserve-a e use o painel autenticado para os próximos cadastros.

## Testes

Execute primeiro `npm run build` em `frontend/vitrine`, depois `npm test` em `api`.
Os testes de páginas exigem o HTML gerado e também verificam SEO, 404 e redirecionamentos.
Os testes usam HTTP local, bcrypt e JWT reais, substituindo somente
as consultas ao banco, sem depender das credenciais do Supabase. Cobrem login, validação
de entrada, consultas parametrizadas, acesso protegido, tokens inválidos e falhas do banco.
Também verificam cadastro autenticado, bloqueio sem JWT, ausência de cadastro
público, limites de username/senha, duplicidade e concorrência, persistência de
hash bcrypt, respostas seguras e login das contas nova e original. O banco é
simulado em memória; esses testes não criam contas no banco real.

Referências: [conexão PostgreSQL no Supabase](https://supabase.com/docs/guides/database/connecting-to-postgres)
e [assinatura e verificação com jsonwebtoken](https://github.com/auth0/node-jsonwebtoken#readme).
