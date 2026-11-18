# Frontend — Papelaria Itapira

A landing fica em `api/public/index.html`. Vitrine, produto, login e administração
ficam nesta aplicação React. O Express serve ambos; o frontend não acessa o banco.

## Executar

1. Instale as dependências com `npm ci` em `api` e em `frontend/vitrine`.
2. Configure a API conforme `api/README.md` e copie `.env.example` deste diretório
   para `.env`, ajustando os valores necessários.
3. Neste diretório, execute `npm run build`.
4. Em `api`, execute `npm start` e abra `http://localhost:3000`.

Para desenvolver o React, mantenha a API em execução e rode `npm run dev` aqui.
Abra `http://localhost:3001/vitrine`. A raiz continua sendo a landing do Express.
CSS, fontes, imagens locais, autenticação e `/products` passam pelo proxy do Vite.
`npm run preview` revisa o bundle React; a verificação de SEO e dos códigos HTTP
deve ser feita pelo Express, depois do build.

## Rotas

| URL | Responsável |
| --- | --- |
| `/` | Landing estática |
| `/vitrine` | React, com categoria, busca e ordenação na URL |
| `/product/:id` | React, com ID numérico do banco, imagem principal e contato |
| `/login` | React, formulário ligado a `/auth/login` |
| `/admin` | React, sessão verificada por `/admin/me` |
| `/sitemap.xml` | Express consulta os produtos atuais e gera as URLs |
| `/robots.txt` | Gerado no build e servido pelo Express |

Os endereços antigos `.html` redirecionam para as rotas atuais.
`/product?id=...` também redireciona diretamente para `/product/:id`.
Páginas e produtos inexistentes retornam HTTP 404. APIs desconhecidas retornam
JSON, sem cair no HTML da aplicação. O acesso aos endpoints `/admin/*` continua
exigindo o JWT existente.

## Catálogo e publicação

O catálogo usa exclusivamente a API Express existente. `catalog.json` deixou de
ser a fonte de produtos e não há produtos fictícios como fallback. O PostgreSQL
é a fonte de dados; o frontend não acessa o banco nem usa chaves do Supabase.

- `GET /products?limit=100&offset=0`: retorna `{ products, pagination }`, com
  `limit`, `offset` e `hasMore`. A vitrine consulta as páginas seguintes para que
  busca, categorias e ordenação considerem todos os produtos.
- `GET /products/:id`: retorna `{ product }`; produto inexistente retorna 404.
- Os produtos têm `id`, `name`, `description`, `price`, `category` e `image`.
  O preço decimal vem como string da API e é formatado em reais na interface.
  `image` contém uma URL: o navegador carrega o arquivo separadamente.
- Cadastro, edição, exclusão e troca de imagem no painel aparecem nas próximas
  consultas, ao entrar novamente na página ou usar o botão de atualização.
  Não há atualização em tempo real nem necessidade de rebuild por produto.
- A Home consulta `/products?limit=6&offset=0` para seus destaques.

`CatalogProvider` compartilha os dados com as páginas e os metadados, cancela
requisições ao sair da rota e evita consultas duplicadas no StrictMode.
`services/catalog.js` valida as respostas, adapta as categorias reais e reutiliza
o serviço HTTP de produtos. `ProductCard`, `ProductImage`, `CatalogState`,
`Showcase` e `Product` preservam o visual e tratam carregamento, erro com nova
tentativa, catálogo vazio, imagem ausente e produto inexistente.

Os uploads já existentes no painel passam pela API, que valida e converte o
arquivo para WebP no Supabase Storage. URLs antigas continuam suportadas.
A preparação de banco e Storage está em [`api/PRODUCTS_API.md`](../../api/PRODUCTS_API.md).

Não há checkout. O botão de WhatsApp usa `VITE_WHATSAPP_NUMBER` e codifica a
mensagem com nome e preço. Sem número configurado, aponta para a seção de contato
da landing; nenhum número fictício é usado pela aplicação.

Antes de publicar, configure `VITE_SITE_URL` com a origem definitiva (por exemplo,
`https://seu-dominio.com.br`) e `VITE_WHATSAPP_NUMBER` com país, DDD e número.
Essas variáveis são públicas e incorporadas ao build: não coloque segredos nelas.
Refaça `npm run build` depois de mudar essas configurações ou o código.
Alterações de produtos não exigem build. No Render, `RENDER_EXTERNAL_URL` é usada
como origem quando `VITE_SITE_URL` não estiver definida.

## Build e SEO

O build gera o bundle em `dist`, compila uma entrada temporária em `dist-ssr` e
pré-renderiza a estrutura dos componentes com React DOM Server. Os HTMLs ficam
em `dist/pages`; o Express escolhe o arquivo pela rota. Os produtos são carregados
pela API no navegador, inclusive quando há filtros na query string.
O build não precisa consultar o banco e não congela o catálogo na publicação.

O build também atualiza os trechos delimitados `seo` e `highlights` da landing e
gera `api/public/assets/icons.svg`. Edite o conteúdo comum da landing normalmente;
edite os componentes ou `src/utils/metadata.js` para mudar os trechos gerados.
Publique `api/public` e `frontend/vitrine/dist` juntos.

Há títulos e descrições por página, canonical, Open Graph, sitemap e dados
estruturados da loja. Não são anunciadas ofertas/estoque fictícios em Schema.org.
Login e administração recebem `noindex` no HTML e no cabeçalho HTTP. A proteção
de acesso continua independente dessa configuração de indexação.

No acesso direto a `/product/:id`, o Express consulta o banco e insere título,
descrição, canonical e Open Graph atuais no HTML. Produto inexistente recebe
HTTP 404 com `noindex`; indisponibilidade do banco recebe 503. O sitemap também
consulta os produtos atuais, sem incluir login ou administração.

**Limitação de SEO:** nome, descrição, preço e cards no corpo das páginas públicas
dependem de JavaScript. A pré-renderização atual entrega a estrutura e o estado de
carregamento, não o catálogo completo. Metadados e sitemap não substituem conteúdo
indexável no corpo do HTML. Esta integração preserva a arquitetura existente e
não adiciona SSR em tempo de requisição, Next.js ou ofertas/estoque fictícios.

**Limitação de escala:** os filtros são locais e a vitrine carrega todas as páginas
da API; isso atende ao catálogo pequeno previsto, mas merece reavaliação se o
volume crescer. Até a página de produto consulta a lista para mostrar relacionados;
uma falha nessa lista não impede a exibição do produto individual.

## Visual e arquivos preservados

`api/public/css/site.css` compartilha a identidade entre landing e React. Tailwind
continua disponível no bundle. Os ícones são da família Material Design de
`react-icons`; a landing usa SVGs gerados da mesma biblioteca, sem outra dependência.

`parts.html` e `product2.html` foram preservados sem edição em `api/public`, por
solicitação. Não são usados como referência nem entregues como páginas do site.
A pasta temporária `public2` foi removida após a consolidação.

## Validação

```sh
# frontend/vitrine
npm run lint
npm run build
npm test

# api (após o build)
npm test
```

Os testes React usam jsdom e fetch simulado: cards, filtros, paginação, detalhe,
WhatsApp, atualização após CRUD, troca de imagem, fallback, cancelamento,
StrictMode e respostas inesperadas. O número de WhatsApp de teste existe somente
nos mocks e nunca é incluído no build da aplicação.

Os testes da API usam Express real e persistência/Storage simulados. Verificam
autorização e CRUD, entrega de assets, acesso direto às rotas, metadados, sitemap
paginado, edição/exclusão sem rebuild, 404 e falhas temporárias. Execute o build
antes dos testes da API. Nenhum desses testes altera registros de produção.

Os testes simulados não comprovam a configuração do banco, bucket ou número real
no Render. A homologação do ambiente publicado deve verificar essas configurações.

Validação desta integração em 17/11/2026: build e lint aprovados, 41 testes React
e 55 testes da API aprovados. O build foi servido pelo Express em Chrome headless
com persistência simulada: vitrine e detalhe verificados em larguras de 320, 390,
768 e 1440 pixels, sem transbordamento horizontal da página e sem erros JavaScript.
A navegação do card ao produto e as capturas de desktop/celular também foram
conferidas. Nenhum registro ou arquivo do Storage de produção foi alterado.

Referências: [React DOM Server](https://react.dev/reference/react-dom/server/renderToString),
[pré-renderização com Vite](https://vite.dev/guide/ssr#pre-rendering-ssg).
