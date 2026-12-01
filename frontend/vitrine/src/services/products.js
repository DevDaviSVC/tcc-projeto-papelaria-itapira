import { clearToken, getToken } from './auth';

async function request(path, { method = 'GET', body, signal } = {}) {
  const headers = { Accept: 'application/json' };
  if (method !== 'GET') headers.Authorization = `Bearer ${getToken()}`;
  if (body && !(body instanceof FormData)) headers['Content-Type'] = 'application/json';
  let response;
  let data;
  const requestSignal = method === 'GET'
    ? AbortSignal.any([...(signal ? [signal] : []), AbortSignal.timeout(15000)]) : signal;
  try {
    response = await fetch(path, { method, headers, signal: requestSignal, cache: 'no-store',
      body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined });
    data = await response.json().catch(error => {
      if (requestSignal?.aborted) throw error;
      return {};
    });
  } catch (error) {
    if (!signal?.aborted && requestSignal?.aborted) throw new Error('O servidor demorou para responder. Tente novamente.');
    if (error.name === 'AbortError') throw error;
    throw new Error('Não foi possível conectar ao servidor. Confira sua conexão e tente novamente.');
  }
  if (response.status === 401) clearToken();
  if (!response.ok) {
    const message = response.status === 401 ? 'Sua sessão expirou. Entre novamente.'
      : response.status === 403 ? 'Você não tem permissão para gerenciar produtos.'
        : typeof data?.error === 'string' && data.error.trim()
          ? data.error : 'Não foi possível concluir a operação. Tente novamente.';
    throw Object.assign(new Error(message), { status: response.status });
  }
  return data;
}

export const listProducts = (offset = 0, signal, limit = 20) => request(`/products?limit=${limit}&offset=${offset}`, { signal });
export const getProduct = (id, signal) => request(`/products/${encodeURIComponent(id)}`, { signal });
export function createProduct(data, image) {
  const body = new FormData();
  Object.entries(data).forEach(([key, value]) => body.append(key, value ?? ''));
  body.append('image', image);
  return request('/admin/products', { method: 'POST', body });
}
export const updateProduct = (id, body) => request(`/admin/products/${encodeURIComponent(id)}`, { method: 'PATCH', body });
export function replaceProductImage(id, image) {
  const body = new FormData();
  body.append('image', image);
  return request(`/admin/products/${encodeURIComponent(id)}/image`, { method: 'PUT', body });
}
export const deleteProduct = id => request(`/admin/products/${encodeURIComponent(id)}`, { method: 'DELETE', body: { confirm: true } });
