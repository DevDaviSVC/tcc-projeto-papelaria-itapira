# Papelaria Itapira — TCC

## Projeto

Sistema web desenvolvido como TCC de Análise e Desenvolvimento
de Sistemas para uma papelaria.

Funcionalidades principais:
- Landing page
- Vitrine de produtos
- Página de produto
- Área administrativa
- CRUD de produtos
- Autenticação do administrador
- Redirecionamento de compra para WhatsApp

Não existe checkout ou pagamento online.

## SEO e acessibilidade

O site será publicado e deverá ser desenvolvido considerando
boas práticas de SEO (Search Engine Optimization).

Priorizar:

- HTML semântico;
- títulos (`title`) descritivos e únicos;
- meta descriptions adequadas;
- hierarquia correta de headings (`h1`, `h2`, `h3`);
- URLs legíveis e estáveis;
- conteúdo textual indexável;
- atributos `alt` em imagens;
- acessibilidade;
- bom desempenho e carregamento rápido;
- responsividade/mobile-first;
- Open Graph quando apropriado;
- sitemap.xml;
- robots.txt;
- dados estruturados (Schema.org) quando aplicáveis.

Evitar depender de JavaScript para disponibilizar conteúdo
essencial para indexação quando houver alternativa simples.

As páginas públicas importantes devem ser desenvolvidas
considerando sua indexação por mecanismos de busca.

A área administrativa não deve ser indexada.

Mudanças de arquitetura relacionadas a SEO devem preservar
a simplicidade e o baixo custo do projeto.

## Stack

- Node.js
- Express
- PostgreSQL
- Supabase para hospedagem do banco
- React para a vitrine
- HTML/CSS/JavaScript para páginas estáticas
- Tailwind CSS
- bcrypt
- JWT

## Ícones e emojis

Para elementos visuais da interface, priorizar bibliotecas de ícones em vez de emojis Unicode inseridos diretamente no HTML ou JSX.

Diretrizes:

- evitar emojis como `🛒`, `👤`, `🔍`, `📦`, `✏️` e `🗑️` para representar ações ou elementos da interface;
- utilizar preferencialmente uma biblioteca de ícones consistente em toda a aplicação;
- na aplicação React, preferir uma biblioteca leve e consolidada, como `lucide-react`, caso já esteja instalada ou sua adição seja justificável;
- evitar instalar múltiplas bibliotecas de ícones para a mesma finalidade;
- manter tamanho, alinhamento e estilo dos ícones consistentes;
- ícones utilizados como botões devem possuir identificação acessível (`aria-label` ou texto associado);
- emojis podem ser utilizados quando fizerem parte do conteúdo textual e não estiverem substituindo elementos funcionais da interface;
- não adicionar uma nova dependência apenas para um único ícone simples quando uma solução já existente no projeto puder ser reutilizada.

Priorizar consistência visual, acessibilidade, baixo impacto no desempenho e simplicidade.

## Arquitetura

Rotas divididas em:
- publicRoutes
- authRoutes
- adminRoutes

Rotas administrativas devem exigir autenticação.

O frontend deve acessar os dados através da API Node,
não diretamente através do banco de dados.

## Papéis administrativos

O sistema deve suportar múltiplos administradores, utilizando dois papéis:

- `OWNER`: administrador principal da loja;
- `ADMIN`: administrador comum.

Deve existir apenas um `OWNER`, destinado ao proprietário da loja.

O primeiro `OWNER` pode ser criado manualmente no banco de dados.

### Cadastro de novos administradores

O cadastro de administradores não deve ser público.

Somente um usuário autenticado com papel `OWNER` pode criar novos administradores.

Novos administradores devem ser criados diretamente com papel:

`ADMIN`

Usuários `ADMIN` não podem criar outros administradores nem alterar papéis administrativos.

### Segurança

A autorização deve ser validada obrigatoriamente no backend.

Não confiar apenas no frontend para restringir funcionalidades.

Ao criar um administrador:

- validar os campos recebidos;
- impedir duplicidade de email/username;
- utilizar bcrypt para gerar o hash da senha;
- nunca armazenar senha em texto puro;
- nunca retornar o password hash;
- utilizar queries parametrizadas.

O JWT deve permitir identificar o administrador autenticado e seu papel, ou o backend deve recuperar essa informação de forma segura antes de autorizar operações.

Não implementar cadastro público de administradores.

## Entrega da aplicação React

O projeto utiliza uma arquitetura híbrida entre páginas estáticas e React.

O servidor Node.js/Express é o ponto de entrada principal da aplicação e deve ser responsável por servir tanto o conteúdo estático quanto o build da aplicação React em produção.

### Páginas estáticas

A Home e outras páginas institucionais simples permanecem como HTML estático dentro de `public` e são servidas diretamente pelo Express.

A rota raiz `/` deve continuar sendo responsabilidade do Express e NÃO deve ser substituída pela aplicação React.

### Aplicação React

A aplicação React deve ser utilizada somente nas áreas dinâmicas do sistema, incluindo:

- vitrine de produtos;
- página individual de produto;
- área administrativa.

Essas páginas devem ser acessíveis através de rotas específicas do servidor, como:

- `/vitrine`
- `/product/:id` (rota canônica atual; preserve o acesso direto e links existentes)
- `/admin`

O React Router é responsável pela navegação interna dessas páginas.

### Desenvolvimento

Durante o desenvolvimento, o Vite pode executar em uma porta própria e utilizar proxy para encaminhar requisições necessárias ao servidor Express.

O servidor Vite existe apenas como ferramenta de desenvolvimento.

### Produção

Em produção, não deve ser necessário executar um servidor Vite separado.

O Vite deve gerar o build da aplicação React, e o Node.js/Express deve servir esse build para as rotas pertencentes ao React.

O Express deve possuir o fallback necessário para que rotas controladas pelo React Router possam ser acessadas diretamente pelo navegador sem resultar em erro 404.

Esse fallback deve ser limitado às rotas pertencentes ao React e não deve interferir em:

- `/`;
- páginas estáticas;
- endpoints da API;
- autenticação;
- arquivos estáticos;
- demais rotas do Express.

### Princípio arquitetural

Manter a seguinte separação:

`Express → ponto de entrada, páginas estáticas, API e entrega do build React`

`React → interfaces dinâmicas`

`React Router → navegação das interfaces React`

`PostgreSQL/Supabase → persistência dos dados`

Não transformar todo o projeto em uma SPA React sem uma justificativa arquitetural explícita.

## Gerenciamento de produtos

O sistema deve possuir gerenciamento completo de produtos através da área administrativa React.

### Operações CRUD

O sistema deve permitir:

- CREATE: cadastrar novos produtos;
- READ: listar e consultar produtos;
- UPDATE: editar informações existentes;
- DELETE: excluir produtos.

As operações de criação, edição e exclusão devem ser permitidas somente a usuários autenticados com papel `OWNER` ou `ADMIN`.

A consulta pública aos produtos não deve exigir autenticação.

Todas as permissões devem ser verificadas no backend.

### Estrutura dos produtos

Respeitar a estrutura existente da tabela de produtos no PostgreSQL.

Priorizar campos adequados ao catálogo da papelaria, como:

- identificador único;
- nome;
- descrição;
- preço;
- imagem principal;
- categoria, caso já exista ou seja necessária.

Não adicionar campos ou funcionalidades desnecessários sem justificativa.

Valores monetários devem utilizar tipos apropriados para precisão decimal no banco, evitando erros de arredondamento.

### Imagens dos produtos

Cada produto deve possuir somente uma imagem principal.

As imagens não devem ser armazenadas diretamente como dados binários no PostgreSQL.

Priorizar armazenamento persistente compatível com o ambiente de produção, reutilizando a solução já existente.

Caso ainda não exista uma solução apropriada, considerar Supabase Storage, priorizando baixo custo e simplicidade.

Não depender de arquivos enviados para o armazenamento temporário do Render, pois podem ser perdidos em reinicializações e novos deploys.

Validar formato, tamanho e tipo dos arquivos enviados.

### Integração com a vitrine

A vitrine React deve consumir os produtos dinamicamente através da API Express.

O PostgreSQL deve ser a fonte única de dados dos produtos.

Produtos cadastrados ou atualizados na administração devem ser refletidos na vitrine através de novas consultas à API, sem necessidade de alterar manualmente os componentes React ou realizar novo deploy.

Evitar dados de produtos hardcoded, exceto mocks utilizados em testes.

### Validação e segurança

- Validar dados obrigatórios no backend.
- Rejeitar preços inválidos ou negativos.
- Utilizar queries SQL parametrizadas.
- Tratar adequadamente produtos inexistentes.
- Não expor credenciais privilegiadas no frontend.
- Não confiar exclusivamente nas validações do React.
- Exigir confirmação antes da exclusão de produtos.

### Boas práticas

- Reutilizar componentes React quando apropriado.
- Evitar duplicação de formulários e lógica de API.
- Manter interfaces responsivas e acessíveis.
- Preservar a identidade visual existente.
- Utilizar ícones conforme as diretrizes do projeto.
- Preservar o funcionamento das rotas React e Express.
- Evitar alterações desnecessárias no banco de dados.
- Utilizar migrations para mudanças estruturais.
- Criar testes automatizados para as operações CRUD.
- Não executar testes destrutivos no banco de produção.

### Escopo

O gerenciamento de produtos não deve incluir checkout ou processamento de pagamentos.

A compra continuará sendo direcionada ao WhatsApp da papelaria.

## Diretrizes

Priorizar:
- simplicidade
- baixo custo
- segurança
- legibilidade
- boas práticas
- valor acadêmico

Evitar:
- overengineering
- dependências desnecessárias
- mudanças grandes de arquitetura
- funcionalidades fora do escopo

Utilizar inglês para nomes de:
- variáveis
- funções
- arquivos
- endpoints

Antes de realizar uma grande alteração arquitetural,
explicar por que ela seria necessária.
