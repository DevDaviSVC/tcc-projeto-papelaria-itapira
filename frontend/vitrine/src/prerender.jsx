import { renderToString, renderToStaticMarkup } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom';
import App from './App';
import Icon from './components/Icon';
export { getMetadata, siteUrl } from './utils/metadata';

export function render(path) {
  return renderToString(<StaticRouter location={path}><App /></StaticRouter>);
}

export function renderIcons() {
  const names = ['arrow', 'forward', 'back', 'sparkle', 'edit', 'heart', 'home', 'inventory', 'category', 'logout', 'menu', 'close', 'price', 'star'];
  return `<svg xmlns="http://www.w3.org/2000/svg">${names.map((name) => {
    const svg = renderToStaticMarkup(<Icon name={name} />);
    return svg.replace(/^<svg[^>]*>/, `<symbol id="${name}" viewBox="0 0 24 24" fill="currentColor">`).replace('</svg>', '</symbol>');
  }).join('')}</svg>`;
}
