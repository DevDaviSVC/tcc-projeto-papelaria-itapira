const grid = document.getElementById('highlightsGrid');
let controller;
function showMessage(message, retry = false) {
  const state = document.createElement('div');
  state.className = 'empty-state';
  state.setAttribute('role', retry ? 'alert' : 'status');
  const text = document.createElement('p');
  text.textContent = message;
  state.append(text);
  if (retry) {
    const button = document.createElement('button');
    button.className = 'button button-quiet';
    button.textContent = 'Tentar novamente';
    button.addEventListener('click', loadHighlights);
    state.append(button);
  }
  grid.replaceChildren(state);
}
function card(product) {
  if (!Number.isInteger(product?.id) || product.id < 1 || typeof product.name !== 'string' ||
      !product.name.trim() || !['number', 'string'].includes(typeof product.price) ||
      !/^(0|[1-9]\d{0,7})(\.\d{1,2})?$/.test(String(product.price))) throw new Error('Invalid product');
  const article = document.createElement('article');
  article.className = 'product-card';
  // Only fixed markup is parsed. All API content is assigned through DOM properties.
  article.innerHTML = '<a class="image-link"><div class="product-image"><svg class="product-symbol" role="img"><use href="/assets/icons.svg#inventory"></use></svg></div></a><div class="product-body"><span class="eyebrow"></span><h3><a></a></h3><p></p><div class="product-bottom"><span class="price"></span><a class="button button-quiet button-small">Ver produto <svg class="icon" aria-hidden="true"><use href="/assets/icons.svg#arrow"></use></svg></a></div></div>';
  article.querySelectorAll('a').forEach(link => { link.href = `/product/${product.id}`; });
  article.querySelector('.image-link').setAttribute('aria-label', `Ver ${product.name}`);
  const fallback = article.querySelector('.product-symbol');
  fallback.setAttribute('aria-label', `Imagem indisponível de ${product.name}`);
  if (product.image) {
    try {
      const url = new URL(product.image, window.location.origin);
      if (['http:', 'https:'].includes(url.protocol)) {
        const image = document.createElement('img');
        image.src = url.href; image.alt = product.name; image.loading = 'lazy';
        image.width = 600; image.height = 500; image.decoding = 'async';
        image.addEventListener('error', () => image.replaceWith(fallback), { once: true });
        fallback.replaceWith(image);
      }
    } catch { /* Keep the fallback icon. */ }
  }
  article.querySelector('.eyebrow').textContent = product.category || 'Sem categoria';
  article.querySelector('h3 a').textContent = product.name;
  article.querySelector('p').textContent = product.description || '';
  article.querySelector('.price').textContent = Number(product.price).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  return article;
}
async function loadHighlights() {
  controller?.abort();
  const current = new AbortController();
  controller = current;
  showMessage('Carregando produtos…');
  try {
    const response = await fetch('/products?limit=6&offset=0', { signal: current.signal, cache: 'no-store', headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error('Unavailable');
    const data = await response.json();
    if (!Array.isArray(data?.products)) throw new Error('Invalid response');
    const cards = data.products.map(card);
    if (current.signal.aborted) return;
    if (!cards.length) showMessage('Nosso catálogo está sendo atualizado. Consulte a loja para conhecer os produtos disponíveis.');
    else grid.replaceChildren(...cards);
  } catch (error) {
    if (!current.signal.aborted) showMessage('Não foi possível carregar os produtos. Tente novamente.', true);
  }
}
if (grid) {
  loadHighlights();
  window.addEventListener('pagehide', () => controller?.abort());
  window.addEventListener('pageshow', event => { if (event.persisted) loadHighlights(); });
}
