import { getProduct, listProducts } from './products';

const unexpected = () => new Error('O servidor retornou dados de produtos inválidos. Tente novamente.');
export function normalizeProduct(raw) {
  if (!raw || !Number.isInteger(raw.id) || raw.id < 1 || typeof raw.name !== 'string' || !raw.name.trim() ||
      !['number', 'string'].includes(typeof raw.price) || !/^(0|[1-9]\d{0,7})(\.\d{1,2})?$/.test(String(raw.price)) ||
      (raw.description != null && typeof raw.description !== 'string') ||
      (raw.category != null && typeof raw.category !== 'string') ||
      (raw.image != null && typeof raw.image !== 'string')) throw unexpected();
  // A null category remains distinct from any category name entered by an admin.
  const categoryLabel = raw.category?.trim() || 'Sem categoria';
  return { ...raw, price: Number(raw.price), description: raw.description || '',
    category: raw.category?.trim() ? `category:${raw.category.trim()}` : 'uncategorized', categoryLabel,
    image: safeImage(raw.image), alt: raw.name };
}
function safeImage(value) {
  if (!value) return '';
  try {
    const url = new URL(value, 'https://local.invalid');
    return ['http:', 'https:'].includes(url.protocol) ? value : '';
  } catch { return ''; }
}

export async function loadCatalog(signal) {
  const products = new Map();
  let offset = 0;
  // Read every page so client-side filters cover the entire catalogue.
  while (true) {
    const data = await listProducts(offset, signal, 100);
    if (!Array.isArray(data?.products) || typeof data.pagination?.hasMore !== 'boolean' ||
        !Number.isInteger(data.pagination.limit) || data.pagination.limit < 1 || data.pagination.limit > 100 ||
        data.pagination.offset !== offset || data.products.length > data.pagination.limit) throw unexpected();
    const previousSize = products.size;
    data.products.map(normalizeProduct).forEach(product => products.set(product.id, product));
    if (!data.pagination.hasMore) break;
    if (!data.products.length || products.size === previousSize) throw unexpected();
    offset += data.pagination.limit;
  }
  return catalogFromProducts([...products.values()]);
}

export function catalogFromProducts(products) {
  const categories = new Map();
  products.forEach(product => categories.set(product.category, product.categoryLabel));
  return { products, categories: [{ slug: 'todos', label: 'Todos os itens' },
    ...[...categories].sort((a, b) => a[1].localeCompare(b[1], 'pt-BR')).map(([slug, label]) => ({ slug, label }))] };
}

export async function loadProduct(id, signal) {
  if (!/^[1-9]\d{0,9}$/.test(id) || Number(id) > 2147483647) throw Object.assign(new Error('Produto não encontrado.'), { status: 404 });
  const data = await getProduct(id, signal);
  const product = normalizeProduct(data?.product);
  if (product.id !== Number(id)) throw unexpected();
  return product;
}
