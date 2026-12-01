export const ADMIN_PAGE_SIZE = 20;

export function adminPage(search = '') {
  const value = new URLSearchParams(search).get('page') || '1';
  const page = Number(value);
  return /^[1-9]\d*$/.test(value) && Number.isSafeInteger(page) &&
    (page - 1) * ADMIN_PAGE_SIZE <= 2147483647 ? page : 1;
}

export function catalogPath(search = '') {
  const page = adminPage(search);
  return `/admin/catalog${page > 1 ? `?page=${page}` : ''}`;
}

export function adminDestination(value) {
  if (typeof value !== 'string') return '/admin';
  // Explicit internal routes prevent open redirects from manipulated login state.
  return /^\/admin(?:\/new|\/catalog(?:\/new|\/[1-9]\d{0,9}\/edit)?)?\/?(?:\?page=[1-9]\d*)?$/.test(value) ? value : '/admin';
}
