const tokenKey = 'papelaria_admin_token';

export const getToken = () => sessionStorage.getItem(tokenKey);
export const clearToken = () => sessionStorage.removeItem(tokenKey);

async function readJson(response) {
  try { return await response.json(); }
  catch { return {}; }
}

export async function login(username, password) {
  const response = await fetch('/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  const body = await readJson(response);
  if (!response.ok) throw new Error(body.error || 'Não foi possível entrar. Tente novamente.');
  if (typeof body.token !== 'string' || !body.token) throw new Error('O servidor não concluiu o login. Tente novamente.');
  sessionStorage.setItem(tokenKey, body.token);
}

export async function getAdmin(signal) {
  const response = await fetch('/admin/me', {
    headers: { Authorization: `Bearer ${getToken()}` }, signal,
  });
  if (response.status === 401) {
    clearToken();
    return null;
  }
  if (!response.ok) throw new Error('Não foi possível verificar sua sessão. Tente novamente.');
  const body = await readJson(response);
  if (!body.admin || typeof body.admin !== 'object') {
    throw new Error('Não foi possível verificar sua sessão. Tente novamente.');
  }
  return body.admin;
}

export async function createAdmin(username, password) {
  const response = await fetch('/admin/admins', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${getToken()}`,
    },
    body: JSON.stringify({ username, password }),
  });
  if (response.status === 401) {
    clearToken();
    const error = new Error('Sua sessão expirou. Entre novamente para cadastrar um administrador.');
    error.status = 401;
    throw error;
  }
  const body = await readJson(response);
  if (!response.ok) {
    const error = new Error(body.error || 'Não foi possível cadastrar o administrador. Tente novamente.');
    error.status = response.status;
    throw error;
  }
  if (!body.admin || body.admin.role !== 'ADMIN') {
    throw new Error('O servidor não confirmou o cadastro. Atualize a página e confira a lista de administradores.');
  }
  return body.admin;
}
