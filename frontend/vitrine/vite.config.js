import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { env as processEnv } from 'node:process'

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
    '^/products(?:/|$|\\?)', '/css', '/fonts', '/js', '/assets',
  ].map((route) => [route, { target: VITE_API_TARGET, changeOrigin: true }]));
  return {
    plugins: [react(), tailwindcss()],
    publicDir: false,
    define: { 'import.meta.env.VITE_SITE_URL': JSON.stringify(siteUrl) },
    build: { assetsDir: 'app-assets' },
    server: { port: 3001, proxy },
    preview: { proxy },
  };
})
