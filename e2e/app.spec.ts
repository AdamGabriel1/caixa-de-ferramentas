import { expect, test } from '@playwright/test';

test('funciona offline, inclusive o worker de regex', async ({ page, context }) => {
  await page.goto('./');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  await page.reload();
  await page.getByRole('navigation').getByRole('link', { name: 'Regex' }).click();
  await page.getByLabel('Expressão regular').fill('\\d+');
  await page.getByLabel('Texto de teste').fill('a1');
  await expect(page.getByText('1 correspondência.')).toBeVisible();
});

test('não salva nem envia o que é digitado', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', (request) => requests.push(`${request.method()} ${request.url()} ${request.postData() ?? ''}`));
  await page.goto('./#/json');
  await page.getByLabel('JSON de entrada').fill('{"senha":"segredo123"}');
  await page.getByRole('navigation').getByRole('link', { name: 'Regex' }).click();
  await page.getByLabel('Expressão regular').fill('segredo123');
  await page.getByLabel('Texto de teste').fill('segredo123');
  await expect(page.getByText('1 correspondência.')).toBeVisible();
  await page.getByRole('navigation').getByRole('link', { name: 'Base64' }).click();
  await page.getByLabel('Texto de entrada').fill('segredo123');
  await expect(page.getByLabel('Base64 gerado')).not.toHaveValue('');

  expect(requests.filter((r) => !r.startsWith('GET http://localhost:4173/caixa-de-ferramentas/') || r.includes('segredo'))).toEqual([]);
  expect(await page.evaluate(async () => [localStorage.length, sessionStorage.length, document.cookie, (await indexedDB.databases()).map((d) => d.name)])).toEqual([0, 0, '', []]);
  // A CSP impede conexões mesmo que algum código tente.
  expect(await page.evaluate(() => fetch('./index.html').then(() => 'enviou', () => 'bloqueado'))).toBe('bloqueado');
});

test('mantém o texto ao trocar de ferramenta', async ({ page }) => {
  await page.goto('./#/json');
  await page.getByLabel('JSON de entrada').fill('[1]');
  await page.keyboard.press('Alt+Shift+Digit3');
  await expect(page.getByLabel('Texto de entrada')).toBeVisible();
  await page.keyboard.press('Alt+Shift+Digit1');
  await expect(page.getByLabel('JSON de entrada')).toHaveValue('[1]');
});

test('segue o tema do sistema e permite trocar', async ({ page }) => {
  const background = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('./');
  const dark = await background();
  await page.getByRole('button', { name: 'Tema claro' }).click();
  expect(await background()).not.toBe(dark);
  await page.keyboard.press('Alt+Shift+D');
  await expect.poll(background).toBe(dark);
});

test('sem erros de console e sem rolagem lateral no celular', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('./');
  for (const name of ['Regex', 'Base64', 'JSON']) {
    await page.getByRole('navigation').getByRole('link', { name, exact: true }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  }
  expect(errors).toEqual([]);
});

test('busca abre a ferramenta', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByLabel('O que você precisa fazer?')).toBeVisible();
  await page.getByLabel('O que você precisa fazer?').fill('zzz');
  await expect(page.getByText('Nenhuma ferramenta encontrada.')).toBeVisible();
  await page.getByLabel('O que você precisa fazer?').fill('expressao');
  await expect(page.locator('.tool-list a')).toHaveCount(1);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Testar expressão regular' })).toBeVisible();
  await expect(page).toHaveTitle('Regex | Caixa de Ferramentas');
  await page.keyboard.press('Alt+Shift+P');
  await expect(page.getByLabel('O que você precisa fazer?')).toBeFocused();
});

test('endereço desconhecido oferece a volta', async ({ page }) => {
  await page.goto('./#/nada');
  await expect(page.getByRole('heading', { name: 'Página não encontrada' })).toBeVisible();
  await page.getByRole('link', { name: 'Ver todas as ferramentas' }).click();
  await expect(page.getByLabel('O que você precisa fazer?')).toBeVisible();
});
