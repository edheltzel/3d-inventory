import { fileURLToPath, URL } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { cloudflare } from '@cloudflare/vite-plugin';
import { VitePWA } from 'vite-plugin-pwa';

const apiModule = fileURLToPath(new URL('./src/client/lib/api.ts', import.meta.url));
const demoApiModule = fileURLToPath(new URL('./src/client/lib/demo-api.ts', import.meta.url));

function demoApi(): Plugin {
  return {
    name: 'layerhouse-demo-api',
    enforce: 'pre',
    async resolveId(source, importer, options) {
      if (!importer || importer === demoApiModule || !/(?:^|\/)api(?:\.ts)?$/.test(source)) return null;
      const resolved = await this.resolve(source, importer, { ...options, skipSelf: true });
      return resolved?.id === apiModule ? demoApiModule : null;
    },
  };
}

export default defineConfig(({ mode }) => {
  const demo = mode === 'demo';
  const appName = demo ? 'Layerhouse demo' : 'Layerhouse';
  return {
    plugins: [
      react(),
      tailwindcss(),
      demo && demoApi(),
      VitePWA({
        registerType: 'prompt',
        injectRegister: false,
        useCredentials: !demo,
        includeAssets: ['favicon.ico', 'favicon.svg', 'apple-touch-icon-180x180.png'],
        manifest: {
          id: demo ? '/?demo' : '/',
          name: appName,
          short_name: appName,
          description: 'Filament, location and printer inventory for your workshop.',
          start_url: '/#/filaments',
          scope: '/',
          display: 'standalone',
          orientation: 'portrait',
          background_color: '#efefed',
          theme_color: '#efefed',
          icons: [
            { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
            { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
            { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
            { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
        workbox: {
          cacheId: demo ? 'layerhouse-demo' : undefined,
          clientsClaim: demo,
          globPatterns: ['**/*.{js,css,html,svg,png,ico,webmanifest}'],
          navigateFallback: 'index.html',
          navigateFallbackDenylist: [/^\/api\//, /^\/cdn-cgi\//],
          cleanupOutdatedCaches: true,
          runtimeCaching: [
            {
              urlPattern: ({ url }) => url.origin === 'https://fonts.googleapis.com',
              handler: 'StaleWhileRevalidate',
              options: { cacheName: demo ? 'layerhouse-demo-fonts-css' : 'google-fonts-css' },
            },
            {
              urlPattern: ({ url }) => url.origin === 'https://fonts.gstatic.com',
              handler: 'CacheFirst',
              options: {
                cacheName: demo ? 'layerhouse-demo-fonts-files' : 'google-fonts-files',
                expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
          ],
        },
      }),
      !demo && cloudflare(),
    ],
    build: demo ? { outDir: 'dist-demo' } : undefined,
    resolve: {
      alias: { '@': fileURLToPath(new URL('./src/client', import.meta.url)) },
    },
    server: {
      host: '0.0.0.0',
      port: 5173,
    },
  };
});
