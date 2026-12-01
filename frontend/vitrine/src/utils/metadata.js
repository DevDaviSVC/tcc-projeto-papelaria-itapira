export const siteUrl = (import.meta.env.VITE_SITE_URL || 'http://localhost:3000').replace(/\/$/, '');

function imageUrl(value) {
  try {
    const url = new URL(value, siteUrl);
    if (['http:', 'https:'].includes(url.protocol)) return url.href;
  } catch { /* Ignore invalid legacy image URLs. */ }
  return null;
}

export function getMetadata(pathname, catalog) {
  pathname = pathname.replace(/\/$/, '') || '/';
  const product = catalog?.products.find((item) => pathname === `/product/${item.id}`);
  const pages = {
    '/': ['Papelaria Itapira — criatividade para todos os dias', 'Papelaria Itapira: materiais escolares, de escritório e muita criatividade. Conheça nossa loja e explore os produtos.'],
    '/vitrine': ['Materiais escolares e papelaria | Papelaria Itapira', 'Explore cadernos, canetas, materiais de arte e escritório da Papelaria Itapira. Consulte preços e disponibilidade com a loja.'],
    '/product': ['Produto | Papelaria Itapira', 'Conheça os produtos da Papelaria Itapira e converse com a loja.'],
    '/login': ['Login administrativo | Papelaria Itapira', 'Acesso exclusivo à administração da Papelaria Itapira.'],
    '/admin': ['Administração | Papelaria Itapira', 'Painel administrativo da Papelaria Itapira.'],
    '/admin/new': ['Cadastrar administrador | Papelaria Itapira', 'Cadastro de administradores pelo proprietário da Papelaria Itapira.'],
    '/admin/catalog': ['Gerenciar produtos | Papelaria Itapira', 'Gerenciamento dos produtos da papelaria.'],
    '/admin/catalog/new': ['Novo produto | Papelaria Itapira', 'Cadastro de produtos da papelaria.'],
  };
  const page = /^\/admin\/catalog\/[^/]+\/edit$/.test(pathname)
    ? ['Editar produto | Papelaria Itapira', 'Edição dos produtos da papelaria.']
    : product ? [`${product.name} | Papelaria Itapira`, product.description || `Conheça ${product.name} na Papelaria Itapira. Consulte a disponibilidade com a loja.`] : pages[pathname];
  const noindex = !page || pathname === '/login' || pathname === '/admin' || pathname.startsWith('/admin/');
  const url = `${siteUrl}${pathname}`;
  const productImage = product?.image ? imageUrl(product.image) : null;
  const structuredData = product ? {
    '@context': 'https://schema.org', '@graph': [
      { '@type': 'Product', '@id': `${url}#product`, name: product.name, url,
        ...(product.description ? { description: product.description } : {}),
        ...(productImage ? { image: productImage } : {}),
        ...(product.categoryLabel && product.categoryLabel !== 'Sem categoria' ? { category: product.categoryLabel } : {}) },
      { '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Início', item: `${siteUrl}/` },
        { '@type': 'ListItem', position: 2, name: 'Produtos', item: `${siteUrl}/vitrine` },
        { '@type': 'ListItem', position: 3, name: product.name, item: url },
      ] },
    ],
  } : !noindex ? {
    '@context': 'https://schema.org', '@type': 'Store',
    name: 'Papelaria Itapira', url: siteUrl,
    image: `${siteUrl}/assets/images/papelaria-itapira-fachada.jpg`,
    address: { '@type': 'PostalAddress', addressLocality: 'Itapira', addressRegion: 'SP', addressCountry: 'BR' },
  } : null;
  return {
    title: page?.[0] || 'Página não encontrada | Papelaria Itapira',
    description: (page?.[1] || 'Este endereço não está disponível. Explore os produtos da Papelaria Itapira.').replace(/\s+/g, ' ').trim().slice(0, 160),
    noindex,
    url,
    image: productImage || `${siteUrl}/assets/images/papelaria-itapira-fachada.jpg`,
    imageAlt: productImage ? product.name : 'Fachada da Papelaria Itapira',
    // Sem avaliações, ofertas ou estoque que não possam ser confirmados pelo catálogo.
    structuredData,
  };
}

export const serializeJson = value => JSON.stringify(value).replace(/</g, '\\u003c');
const escape = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

export function metadataHead(meta) {
  return `<title>${escape(meta.title)}</title>
    <meta name="description" content="${escape(meta.description)}">
    <meta name="robots" content="${meta.noindex ? 'noindex, nofollow' : 'index, follow'}">
    <link rel="canonical" href="${escape(meta.url)}">
    <meta property="og:title" content="${escape(meta.title)}">
    <meta property="og:description" content="${escape(meta.description)}">
    <meta property="og:url" content="${escape(meta.url)}">
    <meta property="og:image" content="${escape(meta.image)}">
    <meta property="og:image:alt" content="${escape(meta.imageAlt)}">
    <meta property="og:type" content="website">
    <meta property="og:locale" content="pt_BR">
    <meta property="og:site_name" content="Papelaria Itapira">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${escape(meta.title)}">
    <meta name="twitter:description" content="${escape(meta.description)}">
    <meta name="twitter:image" content="${escape(meta.image)}">
    <meta name="twitter:image:alt" content="${escape(meta.imageAlt)}">
    ${meta.structuredData ? `<script id="structured-data" type="application/ld+json">${serializeJson(meta.structuredData)}</script>` : ''}`;
}
