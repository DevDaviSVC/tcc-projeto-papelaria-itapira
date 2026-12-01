# Gerenciamento administrativo de produtos

A administração utiliza os endpoints existentes do Express. O dashboard oferece
acesso à listagem e ao cadastro, sem estatísticas calculadas a partir do JSON de
demonstração. O cadastro de administradores continua exclusivo do OWNER.

## Rotas

| Interface React | Finalidade |
| --- | --- |
| `/admin/catalog` | Listagem paginada, edição e exclusão com confirmação |
| `/admin/catalog/new` | Cadastro com imagem obrigatória |
| `/admin/catalog/:id/edit` | Edição e substituição opcional da imagem |

O prefixo `catalog` evita colisão com `/admin/products`, reservado à API.
As três telas usam `RequireAdmin`, aceitam OWNER/ADMIN e possuem `noindex`.
O Express entrega o build nessas rotas, inclusive no acesso direto ao editor.
O Vite encaminha `/products` para a API durante o desenvolvimento.

## Endpoints utilizados

| Método | Endpoint | Uso |
| --- | --- | --- |
| GET | `/products?limit=20&offset=0` | Listagem, 20 produtos por página |
| GET | `/products/:id` | Carregar produto para edição |
| POST | `/admin/products` | Cadastro com FormData e imagem |
| PATCH | `/admin/products/:id` | Alterar nome, descrição, preço e categoria |
| PUT | `/admin/products/:id/image` | Substituir imagem usando FormData |
| DELETE | `/admin/products/:id` | Exclusão com JSON `{ "confirm": true }` |

As escritas reutilizam o JWT guardado pelo serviço de autenticação em
`sessionStorage`. HTTP 401 remove o token e oferece novo login; HTTP 403 informa
a falta de permissão e bloqueia reenvio. As autorizações do backend permanecem.

## Comportamento

- Listagem com carregamento, erro com nova tentativa, estado vazio, imagens,
  identificação, categoria, preço em reais e paginação.
- A página fica na URL (`/admin/catalog?page=2`). Edição, cancelamento e
  voltar/avançar preservam a página. Login iniciado por uma rota protegida
  retorna ao destino interno autorizado, incluindo sua paginação.
- Mantém 20 itens por página e `id DESC` no backend. A API usa `hasMore`, sem
  total geral; a interface informa apenas a quantidade da página. Não há
  busca/filtros administrativos nem um segundo sistema de paginação.
- Botão indisponível não usa cursor de carregamento. A página única é explícita.
  Excluir o último item recua uma página; URLs de páginas inexistentes recuperam
  a primeira página sem percorrer milhares de consultas vazias.
- Consultas GET expiram após 15 segundos e oferecem nova tentativa. Escritas
  não são repetidas automaticamente. Miniaturas reutilizam o fallback de imagem.
- Formulário compartilhado: nome/categoria até 100 caracteres, descrição opcional
  até 5000 e preço decimal de zero a 99999999,99. Aceita vírgula ou ponto decimal
  e envia string com duas casas, sem arredondar a entrada.
- Uma imagem principal, com prévia e validação de MIME/tamanho no cliente.
  A verificação real do conteúdo e de 25 megapixels permanece no backend.
- Cadastro retorna à primeira página, onde aparecem os itens novos; edição e
  cancelamento retornam à página de origem. Salvamentos exibem mensagem de sucesso.
- A edição usa duas operações existentes: primeiro os dados, depois a imagem.
  Se a segunda falhar, o formulário permanece preenchido e informa que os dados
  já foram salvos. Não anuncia sucesso completo nesse caso.
- Exclusão usa diálogo nativo com nome do produto, cancelamento e confirmação.
  Após sucesso, consulta novamente a lista e recua de página se necessário.
- Avisos de limpeza de imagens retornados pela API são exibidos como avisos de
  uma operação concluída, sem repetir automaticamente a escrita.
- Envios em andamento ficam desabilitados e protegidos contra duplicação.

## Arquivos desta etapa

Criados em `frontend/vitrine`:

- `src/pages/AdminProducts.jsx`
- `src/pages/AdminProductEditor.jsx`
- `src/components/AdminProductLayout.jsx`
- `src/components/ProductForm.jsx`
- `src/components/ProductFeedback.jsx`
- `src/services/products.js`
- `src/utils/productForm.js`
- `tests/products.test.mjs`
- `ADMIN_PRODUCTS.md`

Atualizados em `frontend/vitrine`:

- `src/pages/Admin.jsx`: navegação para gerenciamento e retirada do catálogo fictício do painel.
- `src/App.jsx`: rotas protegidas.
- `src/components/RequireAdmin.jsx`: validação explícita de OWNER/ADMIN.
- `src/components/Icon.jsx`: adicionar/excluir pela biblioteca já existente.
- `src/utils/metadata.js`: títulos das novas páginas e `noindex`.
- `src/index.css`: formulário, miniaturas, paginação e diálogo responsivos.
- `scripts/prerender.mjs`: geração das novas páginas administrativas.
- `vite.config.js`: proxy da consulta pública de produtos.
- `package.json` e `package-lock.json`: jsdom 26.1.0 somente para testes.
- `tests/admin.test.mjs`: desativa a descoberta de dependências de navegador
  desnecessária para a renderização de teste.

Atualizados em `api`:

- `routes/public/static/public.js`: entrega das novas páginas, sem alterar os endpoints CRUD.
- `tests/auth.test.js`: acesso direto e `noindex` das novas páginas.

## Validação

Revisão em 22/11/2026: 64 testes React e 60 da API aprovados, incluindo paginação
com 0/1/5/20/21/40/41 itens, histórico, edição e retorno, URLs inválidas e consultas
expiradas. Build, lint e Chrome headless com dados em memória aprovados. Os
resultados abaixo correspondem à implementação original.

- `npm run build --prefix frontend/vitrine`: passou.
- `npm run lint --prefix frontend/vitrine`: passou.
- `npm test --prefix frontend/vitrine`: 17 testes passaram.
- `npm test --prefix api`: 51 testes passaram.

Os testes React usam jsdom, os componentes reais, React Router e fetch simulado.
Cobrem login e CRUD para OWNER/ADMIN, validações, acesso anônimo, expiração,
403, conexão, 404, falha parcial da imagem, paginação, confirmação, avisos de
limpeza e prevenção de envio duplicado. O diálogo é simulado no jsdom; esses
testes não substituem conferência visual em um navegador real.

Os testes da API usam persistência/Storage simulados. Nenhuma migration foi
aplicada e nenhum banco ou bucket remoto foi modificado nesta etapa.

## Dependências e limites

A instalação reportou 10 alertas no conjunto de dependências do frontend
(1 baixo, 1 moderado, 8 altos). Não foi feita atualização forçada de dependências
nem auditoria detalhada nesta etapa.

O backend precisa da preparação de banco/Storage descrita em
`../../api/PRODUCTS_API.md` para funcionar no ambiente real. A conferência com
credenciais e upload reais continua dependendo dessa preparação.

Este documento descreve a etapa administrativa. A integração pública posterior
já conecta vitrine, página de produto e destaques da Home à API Express, sem
catálogo demonstrativo. Consulte o [README atual](README.md) para o fluxo,
validação e limitações de SEO. Não há checkout, pagamentos ou alteração da
arquitetura híbrida.
