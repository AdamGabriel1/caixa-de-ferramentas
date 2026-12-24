import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

// connect-src 'none' faz o próprio navegador bloquear qualquer envio de dados pela página.
const csp = [
  "default-src 'none'",
  "script-src 'self'",
  "worker-src 'self'",
  "style-src 'self'",
  "font-src 'self'",
  "img-src 'self'",
  "manifest-src 'self'",
  "connect-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

export default defineConfig({
  // Caminhos relativos: funciona em usuario.github.io/<qualquer-repositorio>/
  base: './',
  plugins: [
    react(),
    VitePWA({
      // 'prompt' e não 'autoUpdate': recarregar sozinho apagaria o que está digitado.
      registerType: 'prompt',
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png,woff2}'] },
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
      name: 'csp',
      apply: 'build', // em desenvolvimento, o recarregamento do Vite precisa de scripts inline e WebSocket
      transformIndexHtml: () => [
        { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: csp }, injectTo: 'head-prepend' },
      ],
    },
  ],
  // Fontes embutidas como data: seriam bloqueadas pela CSP.
  build: { assetsInlineLimit: 0 },
  test: { include: ['src/**/*.test.ts'] },
});
