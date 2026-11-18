# Implementação administrativa — 18/10/2026

O código e o banco Supabase suportam OWNER e ADMIN. Após a reativação do projeto,
o SQL foi aplicado e a conta existente tornou-se o único OWNER, sem trocar sua senha.

## Comportamento

- `POST /admin/admins`: JWT obrigatório e autorização exclusiva de OWNER.
- `201` ao criar ADMIN; `401` sem autenticação; `403` para ADMIN; `409` para username duplicado.
- O SQL de inserção fixa ADMIN, independentemente do papel enviado pelo cliente.
- Senhas usam bcrypt; respostas não incluem senha ou hash.
- O papel atual vem do banco em cada requisição. JWT antigo não conserva privilégios removidos.
- A interface mostra o cadastro apenas para OWNER e trata 401/403.
- Username continua sendo o identificador; não foi introduzido e-mail.
- Não há cadastro público, alteração de papel pela API ou funcionalidades de produtos novas.

## Banco

O [api/sql/admin-roles.sql](api/sql/admin-roles.sql) já foi aplicado neste Supabase.
Para outras instalações, execute-o antes de publicar.
Ele adiciona `role` com padrão ADMIN, CHECK para OWNER/ADMIN, NOT NULL e índice
único parcial para impedir dois OWNERs. A transação preserva contas e hashes.
Se existir uma única conta, ela vira OWNER. Se houver várias sem OWNER, é
necessário escolher o proprietário por ID na linha `app.owner_id` indicada no SQL.

O SQL foi testado com PostgreSQL 18 local e TLS: conta preservada, rollback em
situação ambígua, reexecução segura, bloqueio de segundo OWNER, papel inválido
e papel nulo. Depois foi aplicado no Supabase em transação, com comparação em
memória para confirmar a preservação de id, username, hash e data da conta existente.

## Validação

| Verificação | Resultado |
| --- | --- |
| Testes API, inclusive em NODE_ENV=production | 35 passaram |
| Renderização React para OWNER/ADMIN, inclusive em produção | 1 passou |
| Lint frontend | Passou |
| Build frontend e pré-renderização | Passaram |
| server.js com PostgreSQL local, TLS e NODE_ENV=production | Passou |
| Login da conta existente de teste após conversão para OWNER | Passou |
| Cadastro/login do novo ADMIN, bcrypt, duplicidade e bloqueio 401/403 com SQL real | Passaram |
| Páginas estáticas/React e /health com banco local real | Passaram |
| Health indisponível com banco simulado | HTTP 503 sem detalhes internos |
| Busca de secrets conhecidos em código versionável e build | Nenhuma ocorrência em 130 arquivos |
| Supabase remoto | SELECT 1 e leitura da tabela passaram com TLS após reativar o projeto |
| Papéis no Supabase | SQL aplicado; exatamente um OWNER e índice único válido |
| RLS da tabela | Habilitada, sem políticas |
| Autorização com banco real | JWT temporário de teste: perfil OWNER 200, validação de campos 400, duplicidade 409 |
| Login inválido com banco real | HTTP 401, sem o antigo erro de coluna ausente |
| Login válido da conta real com senha | Pendente de conferência pelo proprietário; senha atual não disponível localmente |
| Render publicado | Não testado: URL pública/credenciais não disponíveis |

Os dados de teste foram criados apenas no PostgreSQL local isolado e removidos
ao final. O processo de teste foi encerrado. Credenciais reais e `.env` foram
preservados. A busca de secrets conhecidos não é uma auditoria de todo o histórico Git.

## Infraestrutura

`DATABASE_URL` tem precedência sobre as variáveis DB individuais. TLS valida a CA,
e parâmetros da URL não podem desligar essa validação. Pool de até cinco conexões
por processo. O projeto continua compatível com as variáveis DB anteriores.

`GET /health` verifica `SELECT 1`, retorna 200 ou 503 e não divulga detalhes do banco.
O script `npm run db:check --prefix api` verifica também a tabela e um único OWNER.

O [DEPLOY.md](DEPLOY.md) registra os comandos completos, passos no painel, Secret
File, logs e URLs. O `render.yaml` usa `/health`. O Express usa PORT, entrega o
build e não depende de Vite em produção. A validação local não confirma a rede
do Render; esse teste depende de disponibilizar a URL pública após o deploy.

Variáveis de produção: `NODE_ENV`, `DATABASE_URL`, `DB_SSL_CA_PATH`, `JWT_SECRET`,
`JWT_EXPIRES_IN`. Fornecidas pela plataforma: `PORT`, `RENDER_EXTERNAL_URL`.
Alternativa de conexão: `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`.
Opcionais do frontend: `VITE_SITE_URL`, `VITE_WHATSAPP_NUMBER`.
Somente testes locais: `LOCAL_TEST_DATABASE_URL`, `LOCAL_TEST_CA_PATH`.

## Arquivos alterados/criados

| Grupo | Arquivos |
| --- | --- |
| Autorização e persistência | `api/models/adminModel.js`, `api/controllers/adminController.js`, `api/middlewares/authMiddleware.js`, `api/utils/authService.js`, `api/routes/admin/admin.js` |
| Banco e infraestrutura | `api/config/database.js`, `api/config/databaseOptions.js` (novo), `api/sql/admin-roles.sql` (novo), `api/scripts/checkDatabase.js`, `api/server.js`, `api/routes/public/static/public.js`, `api/.env.example`, `render.yaml` |
| Interface | `frontend/vitrine/src/pages/Admin.jsx`, `frontend/vitrine/src/components/AdminRegistration.jsx`, `frontend/vitrine/src/services/auth.js`, `frontend/vitrine/vite.config.js` |
| Testes e comandos | `api/tests/auth.test.js`, `api/tests/database.test.js` (novo), `api/scripts/checkAdminIntegration.js` (novo), `api/package.json`, `frontend/vitrine/tests/admin.test.mjs` (novo), `frontend/vitrine/package.json` |
| Documentação | `api/README.md`, `DEPLOY.md`, `ADMIN_IMPLEMENTATION.md` (novo) |

## Pendências para publicação

1. Conferir no Render as variáveis de conexão e o certificado, sem compartilhar secrets.
2. Testar o login da conta real com a senha do proprietário; db:check já passou.
3. Publicar com os comandos documentados e verificar `/health` na URL do serviço.

Não publique a nova API antes da preparação do banco: sem `role`, o login falha.
O índice impede múltiplos OWNERs, mas um operador com acesso SQL privilegiado
ainda pode remover o único proprietário; a API não oferece essa operação.

Referências: [Supabase](https://supabase.com/docs/guides/database/connecting-to-postgres),
[TLS do node-postgres](https://node-postgres.com/features/ssl),
[Render](https://render.com/docs/deploy-node-express-app).
