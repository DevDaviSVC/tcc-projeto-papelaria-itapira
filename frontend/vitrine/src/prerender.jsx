import { renderToString, renderToStaticMarkup } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom';
import App from './App';
import Icon from './components/Icon';
import { catalogFromProducts, normalizeProduct } from './services/catalog';
import { getMetadata } from './utils/metadata';
export { metadataHead, serializeJson } from './utils/metadata';
export { getMetadata, siteUrl } from './utils/metadata';

export function render(path, initialData) {
  return renderToString(<StaticRouter location={path}><App initialData={initialData} /></StaticRouter>);
}

// Only public catalogue pages use request-time rendering; admin remains client-rendered.
export function renderCatalog(path, rows, rawProduct) {
  const pathname = path.split('?')[0];
  const catalog = rows ? catalogFromProducts(rows.map(normalizeProduct)) : null;
  const product = rawProduct ? normalizeProduct(rawProduct) : null;
  const initialData = { pathname, catalog, product };
  return { html: render(path, initialData), initialData,
    metadata: getMetadata(pathname, product ? { products: [product] } : catalog) };
}

export function renderIcons() {
  const names = ['arrow', 'forward', 'back', 'sparkle', 'edit', 'heart', 'home', 'inventory', 'category', 'logout', 'menu', 'close', 'price', 'star'];
  return `<svg xmlns="http://www.w3.org/2000/svg">${names.map((name) => {
    const svg = renderToStaticMarkup(<Icon name={name} />);
    return svg.replace(/^<svg[^>]*>/, `<symbol id="${name}" viewBox="0 0 24 24" fill="currentColor">`).replace('</svg>', '</symbol>');
  }).join('')}</svg>`;
}
