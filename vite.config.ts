import react from '@vitejs/plugin-react';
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
