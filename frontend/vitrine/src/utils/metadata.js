export const siteUrl = (import.meta.env.VITE_SITE_URL || 'http://localhost:3000').replace(/\/$/, '');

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
  return {
    title: page?.[0] || 'Página não encontrada | Papelaria Itapira',
    description: page?.[1] || 'Este endereço não está disponível. Explore os produtos da Papelaria Itapira.',
    noindex,
    url: `${siteUrl}${pathname}`,
    image: product?.image || `${siteUrl}/assets/images/papelaria-itapira-fachada.jpg`,
    // Não anunciamos disponibilidade de estoque, que é confirmada pela loja.
    structuredData: !noindex && !product ? {
      '@context': 'https://schema.org', '@type': 'Store',
      name: 'Papelaria Itapira', url: siteUrl,
      image: `${siteUrl}/assets/images/papelaria-itapira-fachada.jpg`,
      address: { '@type': 'PostalAddress', addressLocality: 'Itapira', addressRegion: 'SP', addressCountry: 'BR' },
    } : null,
  };
}
