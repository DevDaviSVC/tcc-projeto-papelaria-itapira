# API de produtos — etapa 1

Verificação somente leitura em 01/12/2026 no banco configurado para a API encontrou
`products.category`, a constraint `products_price_range_check`, RLS habilitada e
sem privilégios de leitura/uso para `anon` e `authenticated`. A relação
`supabase_migrations.schema_migrations` não existe nesse banco; portanto, o estado
do schema foi confirmado, mas não há histórico que comprove o registro da migration
`20261102234339_product_catalog_backend.sql`. O teste público da URL de uma imagem
retornou HTTP 200 e `image/webp`; um novo cadastro real integrado não foi executado.

O cadastro está integrado ao formulário React em `/admin/catalog/new`; o banco é acessado
exclusivamente pelo Express via `pg`, e o Supabase Storage guarda os arquivos. O catálogo
demonstrativo não é a fonte dos produtos da vitrine.

## Estrutura encontrada e migration

O banco consultado possui os efeitos de schema e segurança esperados da migration.
Como não há tabela de histórico, isso não comprova que a migration tenha sido
registrada pelo CLI nem confirma que esse banco é o mesmo vinculado ao Render.
Antes de qualquer aplicação em outro ambiente, compare o schema e os grants com
[`20261102234339_product_catalog_backend.sql`](../supabase/migrations/20261102234339_product_catalog_backend.sql).
Não use `db reset` nem reaplique alterações em produção sem confirmar o ambiente.

Ela adiciona somente `category varchar(100)` como coluna nullable, preservando todos os registros,
IDs, URLs e valores. Os registros anteriores continuam com categoria nula até uma edição.
O preço já usa decimal e não sofre conversão. Um CHECK limita novos valores a `0..99999999.99`.
O CHECK é `NOT VALID` para não impedir a instalação em bases com dados antigos inconsistentes;
ele é aplicado a novas inserções e atualizações. Após revisar eventuais dados anteriores, pode-se
executar `ALTER TABLE public.products VALIDATE CONSTRAINT products_price_range_check;`.

A migration mantém RLS e revoga privilégios de `PUBLIC`, `anon` e `authenticated` na tabela
e sequência. Não adiciona políticas públicas de escrita. A conexão `pg` existente deve continuar
usando o papel servidor apropriado. A consulta pública ocorre pela API Express.

## Configuração de imagens

No `api/.env` e nas variáveis do serviço Render:

- `SUPABASE_URL`: origem HTTPS do projeto Supabase.
- `SUPABASE_SECRET_KEY`: chave secreta do projeto para uso exclusivo no backend.
- `SUPABASE_SERVICE_ROLE_KEY`: alternativa legada à chave secreta; configure apenas uma delas.
- `SUPABASE_STORAGE_BUCKET`: opcional; padrão `products`.

Nunca use nomes `VITE_*` para essas chaves, não envie a chave ao React e não confunda a chave
do Storage com `JWT_SECRET` ou a senha PostgreSQL. As variáveis de conexão/JWT existentes
continuam iguais. O Storage é configurado sob demanda: sua ausência retorna 503 no upload,
sem impedir a inicialização da API, autenticação ou consulta de produtos.

Depois de definir as variáveis:

```sh
npm run storage:setup --prefix api
```

O comando cria, se ausente, um bucket com **leitura pública**, limite de **5 MiB** e MIME
permitido `image/webp`. Se o bucket já existir com configurações divergentes, o comando
falha sem alterar esse bucket. Somente imagens públicas de catálogo devem ser colocadas nele.
Não crie políticas de INSERT/UPDATE/DELETE para `anon` ou `authenticated` em `storage.objects`.
Revise políticas globais existentes em instalações diferentes: o JWT próprio da aplicação
é validado no Express e não é um token Supabase Auth. O SDK privilegiado roda só no servidor.

O cliente envia JPEG, PNG ou WebP. O backend aceita exatamente um arquivo, limita o tamanho,
decodifica o conteúdo, confere o formato real, rejeita animação/corrupção e imagens acima
de 25 megapixels, remove metadados, redimensiona até 2000 × 2000 sem ampliar e converte para WebP.
O nome no Storage é `products/<uuid>.webp`; não é derivado do nome enviado pelo usuário.
Não há arquivos persistidos no disco do Render nem dados binários no PostgreSQL.

Cada produto tem uma URL `image`. O cadastro exige imagem; a troca substitui essa URL.
Excluir o produto remove também sua imagem gerenciada. URLs externas antigas são preservadas
e nunca são buscadas ou apagadas pela API. Não existe endpoint para cadastrar URLs arbitrárias.

Banco e Storage não compartilham transação. A substituição usa atualização condicional para
detectar concorrência (409). Em falha de SQL, o backend tenta limpar o upload novo, conferindo
antes se alguma linha já o referencia. Após troca/exclusão bem-sucedida, falhas ao remover o
arquivo antigo retornam sucesso com `warnings` e geram `PRODUCT_IMAGE_CLEANUP_PENDING` no log.
Timeouts de upload geram `PRODUCT_IMAGE_UPLOAD_FAILED` com o caminho gerado: o provedor pode
ter concluído a gravação. Não há limpeza automática periódica nesta etapa.

Para recuperar uma limpeza pendente, use a URL pública do arquivo indicado no log:

```sh
npm run storage:cleanup --prefix api -- "https://SEU-PROJETO.supabase.co/storage/v1/object/public/products/products/UUID.webp"
# Depois de conferir o dry-run, confirmar explicitamente:
npm run storage:cleanup --prefix api -- "https://SEU-PROJETO.supabase.co/storage/v1/object/public/products/products/UUID.webp" --delete
```

Esse comando só aceita caminhos gerados pela aplicação, verifica se o arquivo ainda é
referenciado e nunca varre ou apaga o bucket inteiro. Aguarde o término de qualquer upload
que tenha sofrido timeout antes da limpeza manual.

## Endpoints

| Método e rota | Acesso | Corpo | Resultado |
| --- | --- | --- | --- |
| `GET /products?limit=20&offset=0` | Público | — | 200, `{ products, pagination }` |
| `GET /products/:id` | Público | — | 200, `{ product }` |
| `POST /admin/products` | OWNER ou ADMIN | multipart com dados e `image` | 201, `{ product }`, Location `/products/:id` |
| `PATCH /admin/products/:id` | OWNER ou ADMIN | JSON parcial | 200, `{ product }` |
| `PUT /admin/products/:id/image` | OWNER ou ADMIN | multipart apenas `image` | 200, `{ product }` |
| `DELETE /admin/products/:id` | OWNER ou ADMIN | JSON `{ "confirm": true }` | 200, `{ message }` |

As escritas exigem `Authorization: Bearer <JWT>`. O middleware existente consulta o papel
atual do administrador no banco e só autentica OWNER/ADMIN. A regra exclusiva de OWNER
para `POST /admin/admins` não foi alterada. A interface de produtos pede confirmação ao
usuário antes de enviar o DELETE; a flag no corpo evita chamadas acidentais, mas não é autorização.

IDs são inteiros positivos do PostgreSQL, diferentes dos slugs do catálogo JSON demonstrativo.
A listagem ordena por ID decrescente, com limite padrão 20, máximo 100 e offset não negativo.

### Campos

| Campo | Cadastro | Edição | Regras |
| --- | --- | --- | --- |
| `name` | Obrigatório | Opcional | Texto não vazio, até 100 caracteres |
| `description` | Opcional | Opcional; `null` limpa | Até 5000 caracteres |
| `price` | Obrigatório | Opcional | `0..99999999.99`, até 2 casas, ponto decimal |
| `category` | Obrigatório | Opcional | Texto não vazio, até 100 caracteres |
| `image` | Arquivo obrigatório | Pela rota de imagem | Um JPEG/PNG/WebP, até 5 MiB |

Espaços nas extremidades dos textos são removidos. Campos desconhecidos são rejeitados.
Use string decimal para `price`, como `"12.90"`; a resposta mantém string com duas casas,
sem conversão do decimal PostgreSQL para ponto flutuante JavaScript.

### Cadastro na interface React

```js
const body = new FormData();
body.append('name', 'Caderno universitário');
body.append('description', 'Caderno com 200 folhas');
body.append('price', '29.90');
body.append('category', 'Cadernos');
body.append('image', fileInput.files[0]);
const response = await fetch('/admin/products', {
  method: 'POST',
  headers: { Authorization: `Bearer ${token}` },
  body,
});
// Não defina Content-Type manualmente em FormData: o navegador inclui o boundary.
const result = await response.json();
```

Exemplo de resposta 201/200:

```json
{
  "product": {
    "id": 6,
    "name": "Caderno universitário",
    "description": "Caderno com 200 folhas",
    "price": "29.90",
    "category": "Cadernos",
    "image": "https://SEU-PROJETO.supabase.co/storage/v1/object/public/products/products/UUID.webp",
    "created_at": "2026-11-02T12:00:00.000Z",
    "updated_at": "2026-11-02T12:00:00.000Z"
  }
}
```

Listagem: `{"products":[...],"pagination":{"limit":20,"offset":0,"hasMore":false}}`.
PATCH envia, por exemplo, `{"price":"34.90","description":null}` com `Content-Type: application/json`.
Troca de imagem envia novo FormData contendo apenas `image`.
Exclusão envia `{"confirm":true}` com `Content-Type: application/json`.

### Erros

Formato preservado do projeto: `{"error":"Mensagem legível"}`.

| HTTP | Situação |
| --- | --- |
| 400 | Campos, ID, paginação, JSON ou multipart inválidos; imagem ausente; exclusão não confirmada |
| 401 | JWT ausente/inválido/expirado, conta removida ou papel não administrativo |
| 404 | Produto inexistente |
| 409 | Produto alterado/excluído durante troca de imagem |
| 413 | Limite de arquivo/corpo excedido |
| 415 | Content-Type não suportado ou imagem inválida/corrompida/animada |
| 500 | Falha interna/banco, sem SQL, credenciais ou detalhes internos |
| 502 | Upload/serviço Storage indisponível |
| 503 | Storage não configurado |

Sucesso com limpeza pendente inclui `warnings: ["..."]`. A operação no banco já foi concluída;
não repita o cadastro/exclusão por causa desse aviso.

## Testes e publicação

```sh
npm test --prefix api
```

Os testes HTTP usam JWT, validações, Multer e Sharp reais; persistência e Storage são mocks.
Os testes do SDK interceptam fetch para conferir headers, erros e limites de remoção.
Nenhum deles conecta ao banco remoto. A suíte também preserva os testes anteriores de
autenticação, administradores, TLS/configuração, rotas e entrega do build já existente.

Integração opcional com PostgreSQL local vazio:

```sh
# Configure LOCAL_TEST_DATABASE_URL para localhost/product_validation e LOCAL_TEST_CA_PATH.
# O cluster de teste deve possuir os papéis anon e authenticated, sem privilégios especiais.
npm run test:products:integration --prefix api
```

O script recusa outro host/nome de banco, cria tabelas somente se não existirem, testa
migration/reexecução/preservação, login OWNER/ADMIN, CRUD SQL real e concorrência de imagem.
Remove apenas as tabelas que ele próprio criou. Storage continua simulado. Use exclusivamente
um banco local descartável; nunca configure esse script com a URL de produção.

As dependências adicionadas têm versões fixas no package.json/lockfile: Supabase JS, Multer
e Sharp. O Render continua usando os comandos existentes; não precisa de volume persistente
nem outro processo. Não omita dependências opcionais do npm, pois incluem o binário Linux do Sharp.
O Blueprint e os comandos de execução permanecem os descritos em `DEPLOY.md`; a interface
React usa o mesmo endpoint autenticado da API e não acessa o PostgreSQL ou Storage diretamente.

Validação local mais recente: 61 testes da API, 68 do frontend, lint e build passaram.
Os fluxos administrativos/Storage automatizados usam mocks. O schema do banco configurado
foi consultado somente em leitura; o upload novo integrado não foi executado. Uma imagem já
armazenada foi lida pela URL pública (HTTP 200, `image/webp`).

Uma tentativa atual de `npm audit` falhou porque a conexão com o registry não validou o
certificado TLS; nenhum `audit fix` ou atualização automática foi executado. Uma verificação
anterior registrou alertas transitivos, que precisam ser reavaliados quando a consulta ao
registry puder ser feita com TLS confiável.

Referências oficiais: [upload](https://supabase.com/docs/guides/storage/uploads/standard-uploads),
[controle de acesso](https://supabase.com/docs/guides/storage/security/access-control),
[remoção de objetos](https://supabase.com/docs/reference/javascript/storage-from-remove),
[Multer](https://expressjs.com/en/resources/middleware/multer/),
[Sharp](https://sharp.pixelplumbing.com/api-constructor/).

## Estado atual da interface administrativa

Atualização em 01/12/2026: o formulário React em `/admin/catalog/new` envia os campos e a
imagem em `multipart/form-data`, mostra prévia local, permite remover/substituir o arquivo e
impede envios repetidos. A criação exige uma imagem; edição sem novo arquivo mantém a imagem
atual. O componente público de imagem usa a URL persistida e apresenta fallback quando ela
falha. API e Storage são exercitados com mocks nos testes automatizados.

Nesta revisão, passaram 61 testes da API, 68 testes do frontend, lint e build React. Nenhum
produto foi criado e nenhum objeto foi gravado no Supabase. Uma imagem já existente foi
carregada pela URL pública com HTTP 200 e `image/webp`; isso não confirma upload novo, limite
de tamanho/MIME do bucket nem persistência ponta a ponta no ambiente Render.
