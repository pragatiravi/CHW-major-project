import { Buffer } from 'node:buffer';
import process from 'node:process';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

function vercelApiDevPlugin() {
  return {
    name: 'vercel-api-dev-middleware',
    configureServer(server) {
      const env = loadEnv(server.config.mode || 'development', process.cwd(), '');
      for (const [k, v] of Object.entries(env)) {
        if (!process.env[k]) process.env[k] = v;
      }

      server.middlewares.use(async (req, res, next) => {
        const cleanUrl = (req.url || '').split('?')[0];
        const routeModuleMap = {
          '/api/chat': '/api/chat.js',
          '/api/analyze': '/api/analyze.js',
          '/api/health': '/api/health.js',
          '/api/register': '/api/register.js'
        };
        const targetModule = routeModuleMap[cleanUrl];
        if (targetModule && (req.method === 'POST' || (cleanUrl === '/api/health' && req.method === 'GET'))) {
          try {
            if (req.method === 'POST') {
              const chunks = [];
              for await (const chunk of req) {
                chunks.push(chunk);
              }
              const rawBody = Buffer.concat(chunks).toString();
              try {
                req.body = JSON.parse(rawBody || '{}');
              } catch {
                req.body = {};
              }
            } else {
              const queryString = (req.url || '').split('?')[1] || '';
              req.query = Object.fromEntries(new URLSearchParams(queryString));
            }

            const { default: handler } = await server.ssrLoadModule(targetModule);
            const customRes = {
              status(code) {
                res.statusCode = code;
                return this;
              },
              setHeader(k, v) {
                res.setHeader(k, v);
                return this;
              },
              write(chunk) {
                res.write(chunk);
                return true;
              },
              end() {
                res.end();
              },
              json(data) {
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify(data));
              }
            };
            await handler(req, customRes);
          } catch (err) {
            console.error(`Vite dev ${cleanUrl} error:`, err);
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: err.message }));
          }
          return;
        }
        next();
      });
    }
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    vercelApiDevPlugin(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icons.svg', 'icons/*.svg', 'icons/*.png'],
      manifest: {
        name: 'Community Health Worker (CHW) Healthcare Toolkit',
        short_name: 'CHW Toolkit',
        description: 'Offline-First Frontline Community Healthcare & Clinical Decision Support Toolkit',
        theme_color: '#0284c7',
        background_color: '#f8fafc',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        icons: [
          {
            src: '/icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png'
          },
          {
            src: '/icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png'
          },
          {
            src: '/icons/icon-maskable.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable'
          },
          {
            src: '/icons/icon-192.svg',
            sizes: '192x192',
            type: 'image/svg+xml'
          },
          {
            src: '/icons/icon-512.svg',
            sizes: '512x512',
            type: 'image/svg+xml'
          }
        ]
      },
      workbox: {
        importScripts: ['/notification-sw.js'],
        globPatterns: ['**/*.{js,css,html,svg,png,woff,woff2}'],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-stylesheets',
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24 * 365
              }
            }
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-webfonts',
              expiration: {
                maxEntries: 30,
                maxAgeSeconds: 60 * 60 * 24 * 365
              },
              cacheableResponse: {
                statuses: [0, 200]
              }
            }
          }
        ]
      }
    })
  ]
});
