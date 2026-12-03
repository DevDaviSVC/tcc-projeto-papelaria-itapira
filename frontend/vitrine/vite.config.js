import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { env as processEnv } from 'node:process'
import { readFile } from 'node:fs/promises'
import path from 'node:path'

const knownPages = new Set(['/vitrine', '/product', '/login', '/admin', '/admin/new', '/admin/catalog', '/admin/catalog/new'])
const apiPrefixes = ['/auth', '/admin/me', '/admin/admins', '/admin/products', '/products', '/health', '/robots.txt', '/sitemap.xml']
const expressPages = new Set(['/', '/index.html', '/vitrine.html', '/admin.html', '/login.html', '/product.html'])
const staticPrefixes = ['/assets', '/app-assets', '/css', '/fonts', '/js']
const vitePrefixes = ['/src', '/@', '/node_modules', '/vite']

function isKnownReactPage(pathname) {
  const page = pathname.replace(/\/$/, '') || '/'
  const productMatch = /^\/product\/([1-9]\d{0,9})$/.exec(page)
  const editorMatch = /^\/admin\/catalog\/([1-9]\d{0,9})\/edit$/.exec(page)
  const validId = value => Boolean(value) && Number(value) <= 2147483647
  return knownPages.has(page) || validId(productMatch?.[1]) || validId(editorMatch?.[1])
}

function routeStatusPlugin() {
  return {
    name: 'react-route-status',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!['GET', 'HEAD'].includes(req.method)) return next()
        let pathname
        try { pathname = new URL(req.url || '/', 'http://vite.local').pathname } catch { return next() }
        if (expressPages.has(pathname)) return next()
        if (vitePrefixes.some(prefix => pathname === prefix || pathname.startsWith(`${prefix}/`))) return next()

        const isApi = apiPrefixes.some(prefix => pathname === prefix || pathname.startsWith(`${prefix}/`))
        const isStaticPrefix = staticPrefixes.some(prefix => pathname === prefix || pathname.startsWith(`${prefix}/`))
        if (isApi) return next()
        if (isStaticPrefix) return next()
        if (path.extname(pathname) !== '') {
          res.statusCode = 404
          res.setHeader('X-Robots-Tag', 'noindex')
          res.setHeader('Content-Type', 'text/plain; charset=utf-8')
          return res.end(req.method === 'HEAD' ? undefined : 'Recurso não encontrado')
        }
        if (isKnownReactPage(pathname)) return next()

        res.statusCode = 404
        res.setHeader('X-Robots-Tag', 'noindex')
        res.setHeader('Cache-Control', 'no-store')
        if (pathname === '/admin' || pathname.startsWith('/admin/')) {
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          return res.end(req.method === 'HEAD' ? undefined : JSON.stringify({ error: 'Recurso não encontrado' }))
        }
        try {
          const template = await readFile(path.resolve(server.config.root, 'index.html'), 'utf8')
          const html = await server.transformIndexHtml(req.url || '/', template)
          res.setHeader('Content-Type', 'text/html; charset=utf-8')
          return res.end(req.method === 'HEAD' ? undefined : html)
        } catch (error) {
          return next(error)
        }
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', 'VITE_');
  const { VITE_API_TARGET = 'http://localhost:3000' } = env;
  const configuredSiteUrl = processEnv.VITE_SITE_URL || env.VITE_SITE_URL || processEnv.RENDER_EXTERNAL_URL;
  const siteUrl = configuredSiteUrl || 'http://localhost:3000';
  if (processEnv.RENDER === 'true') {
    try {
      const origin = new URL(siteUrl);
      if (!configuredSiteUrl || origin.protocol !== 'https:' || origin.pathname !== '/' || origin.search || origin.hash || origin.username || origin.password || ['localhost', '127.0.0.1', '::1'].includes(origin.hostname)) throw new Error();
    } catch {
      throw new Error('Configure VITE_SITE_URL com uma origem HTTPS pública ou confirme RENDER_EXTERNAL_URL antes do build no Render.');
    }
  }
  const proxy = Object.fromEntries([
    '^/(?:$|\\?|index\\.html(?:\\?|$))', '/auth', '/health', '^/admin/(?:me|products|admins)(?:/|$|\\?)',
    '^/products(?:/|$|\\?)', '/css', '/fonts', '/js', '/assets', '/app-assets', '/robots.txt', '/sitemap.xml',
    '/vitrine.html', '/admin.html', '/login.html', '/product.html',
  ].map((route) => [route, { target: VITE_API_TARGET, changeOrigin: true }]));
  return {
    plugins: [routeStatusPlugin(), react(), tailwindcss()],
    publicDir: false,
    define: { 'import.meta.env.VITE_SITE_URL': JSON.stringify(siteUrl) },
    build: { assetsDir: 'app-assets' },
    server: { port: 3001, proxy },
    preview: { proxy },
  };
})
