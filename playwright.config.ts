import { defineConfig, devices } from '@playwright/test';

// Testa a versão de produção em subpasta, como no GitHub Pages.
const url = 'http://localhost:4173/caixa-de-ferramentas/';

export default defineConfig({
  testDir: 'e2e',
  forbidOnly: !!process.env.CI,
  use: { ...devices['Desktop Chrome'], baseURL: url, locale: 'pt-BR', permissions: ['clipboard-read', 'clipboard-write'] },
  webServer: {
    command: 'npm run build && npm run preview -- --base /caixa-de-ferramentas/ --port 4173 --strictPort',
    url,
    reuseExistingServer: false,
  },
});
