import { cpSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';
import { base } from './base.ts';

// connect-src 'none' faz o próprio navegador bloquear qualquer envio de dados pela página.
const csp = [
  "default-src 'none'",
  "script-src 'self'",
  "worker-src 'self'",
  "style-src 'self'",
  "font-src 'self'",
  "img-src 'self' blob:",
  "manifest-src 'self'",
  "connect-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

export default defineConfig({
  base,
  plugins: [
    react(),
    VitePWA({
      // 'prompt' e não 'autoUpdate': recarregar sozinho apagaria o que está digitado.
      registerType: 'prompt',
      workbox: {
        globPatterns: ['**/*.{js,mjs,css,html,svg,png,woff2,wasm,pfb,ttf}'],
        // Tabelas de PDFs asiáticos sem fonte embutida: 1,7 MB que quase ninguém usa. Ficam salvas após o primeiro uso.
        runtimeCaching: [{ urlPattern: ({ url }) => url.pathname.includes('/pdfjs/cmaps/'), handler: 'CacheFirst', options: { cacheName: 'pdfjs-cmaps' } }],
      },
      manifest: {
        name: 'Caixa de Ferramentas',
        short_name: 'Ferramentas',
        description: 'JSON, regex e Base64 no navegador, sem enviar dados.',
        lang: 'pt-BR',
        start_url: '.',
        scope: '.',
        display: 'standalone',
        theme_color: '#0f4a4c',
        background_color: '#0f4a4c',
        icons: [
          { src: 'icone-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icone-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icone-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
    {
      // Fontes, tabelas de caracteres e decodificadores que o pdf.js busca só quando o PDF precisa.
      name: 'pdfjs-assets',
      config() {
        const from = 'node_modules/pdfjs-dist';
        for (const folder of ['cmaps', 'standard_fonts']) cpSync(`${from}/${folder}`, `public/pdfjs/${folder}`, { recursive: true });
        for (const file of ['jbig2.wasm', 'openjpeg.wasm', 'qcms_bg.wasm']) cpSync(`${from}/wasm/${file}`, `public/pdfjs/wasm/${file}`);
      },
    },
    {
      name: 'csp',
      apply: 'build', // em desenvolvimento, o recarregamento do Vite precisa de scripts inline e WebSocket
      transformIndexHtml: () => [
        { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: csp }, injectTo: 'head-prepend' },
      ],
    },
  ],
  // Fontes embutidas como data: seriam bloqueadas pela CSP.
  build: { assetsInlineLimit: 0, chunkSizeWarningLimit: 1000 },
  test: { include: ['src/**/*.test.ts'] },
});
