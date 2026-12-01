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

O build gera o bundle em `dist`, compila o renderizador em `dist-ssr` e
pré-renderiza as estruturas com React DOM Server. Em `/vitrine` e `/product/:id`,
o Express consulta os produtos atuais e reutiliza esse renderizador para entregar
conteúdo e metadados completos. Somente essas páginas públicas usam renderização
por requisição. Home continua estática; login/admin continuam no cliente.
O build não precisa consultar o banco e não congela o catálogo na publicação.

O build também atualiza os trechos delimitados `seo` e `highlights` da landing e
gera `api/public/assets/icons.svg`. Edite o conteúdo comum da landing normalmente;
edite os componentes ou `src/utils/metadata.js` para mudar os trechos gerados.
Publique `api/public`, `frontend/vitrine/dist` e `frontend/vitrine/dist-ssr` juntos.
Mantenha as dependências de produção do frontend: o renderizador usa React,
React DOM, React Router e react-icons existentes. Não há outro servidor.

Há títulos e descrições por página, canonical, Open Graph, sitemap e dados
estruturados da loja. Não são anunciadas ofertas/estoque fictícios em Schema.org.
Login e administração recebem `noindex` no HTML e no cabeçalho HTTP. A proteção
de acesso continua independente dessa configuração de indexação.

Nome, descrição, preço, imagem e links já estão no HTML das páginas públicas React.
O estado inicial público é serializado com escape de `<` e reutilizado na
hidratação, inclusive em URLs filtradas. O navegador revalida os dados pela API,
preservando atualização após CRUD e histórico. Relacionados são carregados depois,
sem impedir o HTML do produto. Produto inexistente recebe 404 e `noindex`;
falha de banco retorna 503 com Retry-After. O sitemap consulta os produtos atuais.

Build, Express e React compartilham title, description, canonical, Open Graph e
Twitter Card. Filtros usam canonical da vitrine principal. JSON-LD inclui Store
e, no detalhe, Product e BreadcrumbList correspondentes à navegação visível.
Não são inventados ofertas, avaliações, disponibilidade ou dados comerciais.
Product sem Offer/review não garante resultados enriquecidos do Google.
Robots permite ler `noindex` em admin/login; não funciona como autorização.
Endpoints internos também recebem X-Robots-Tag e não entram no sitemap.

**Limitações:** destaques da Home ainda carregam por JavaScript; o conteúdo
institucional é estático e há link para a vitrine acessível sem JavaScript.
Filtros interativos e administração precisam de JavaScript. Indexação e ranking
dependem dos buscadores e devem ser acompanhados após a publicação.

**Limitação de escala:** os filtros são locais e a vitrine carrega todas as páginas
da API. O HTML da vitrine também consulta todo o catálogo; isso atende ao catálogo
pequeno previsto, mas aumenta latência e tamanho da resposta se o volume crescer.
Até a página de produto consulta a lista no navegador para mostrar relacionados;
uma falha nessa lista não impede a exibição do produto individual.

## Visual e arquivos preservados

`api/public/css/site.css` compartilha a identidade entre landing e React. Tailwind
continua disponível no bundle. Os ícones são da família Material Design de
`react-icons`; a landing usa SVGs gerados da mesma biblioteca, sem outra dependência.

`parts.html` e `product2.html` foram preservados sem edição em `api/public`, por
solicitação. Não são usados como referência nem entregues como páginas do site.
A pasta temporária `public2` foi removida após a consolidação.

## Validação

Revisão em 22/11/2026: 64 testes React e 60 da API aprovados, incluindo conteúdo
sem JavaScript, JSON-LD, escape, filtros em múltiplas páginas, hidratação e
paginação administrativa. Build e lint passaram. Teste opcional no navegador:

```sh
npm run test:browser --prefix api
```

Executar na raiz após o build. Usa Chrome/Edge instalado, Express e dados em
memória, bloqueando acesso real ao banco. Testa 320/390/768/1440px, login,
OWNER/ADMIN, edição, exclusão, paginação e erros JavaScript. Capturas ficam em
`.deploy-check/browser/` (não versionadas). Use `BROWSER_PATH` se necessário.
Esse teste não roda no build do Render. Os registros abaixo são históricos.

O `server.js` também foi iniciado com `NODE_ENV=production`, porta temporária e
configuração local existente. Consultas somente de leitura confirmaram 200 em
`/health`, `/`, `/vitrine`, `/products` e no HTML de um produto real, incluindo
o estado inicial; `/admin/me` sem token retornou 401. O processo foi encerrado.
Nenhum registro ou arquivo do Storage foi alterado nessa conferência. Isso não
substitui a homologação da URL publicada no Render.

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
[hidratação React](https://react.dev/reference/react-dom/client/hydrateRoot),
[pré-renderização com Vite](https://vite.dev/guide/ssr#pre-rendering-ssg),
[SEO JavaScript](https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics),
[BreadcrumbList](https://schema.org/BreadcrumbList).
