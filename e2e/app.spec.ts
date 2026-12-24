import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';

test('todas as ferramentas funcionam offline, mesmo sem terem sido abertas antes', async ({ page, context }) => {
  await page.goto('./');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  await page.reload();
  const open = (name: string) => page.getByRole('navigation').getByRole('link', { name }).click();

  await open('Regex');
  await page.getByLabel('Expressão regular').fill('\\d+');
  await page.getByLabel('Texto de teste').fill('a1');
  await expect(page.getByText('1 correspondência.')).toBeVisible();

  await open('JSON');
  await page.getByLabel('JSON de entrada').fill('[1]');
  await expect(page.getByText('JSON válido.')).toBeVisible();

  await open('Base64');
  await page.getByLabel('Texto de entrada').fill('a');
  await expect(page.getByLabel('Base64 gerado')).toHaveValue('YQ==');

  await open('Imagens');
  await page.getByLabel('Escolher imagens').setInputFiles('public/icone-192.png');
  await page.getByRole('button', { name: 'Converter imagem' }).click();
  await expect(page.getByRole('button', { name: /Baixar icone-192.png/ })).toBeVisible();

  await open('PDF');
  const pdf = await PDFDocument.create();
  pdf.addPage([200, 300]).drawText('oi', { size: 90, x: 20, y: 100 });
  await page.getByLabel('Escolher PDFs').setInputFiles({ name: 'a.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await pdf.save()) });
  await expect(page.locator('.thumbnail canvas')).toHaveCount(1);
  await page.getByRole('button', { name: 'Gerar PDF' }).click();
  await expect(page.getByText('PDF pronto.')).toBeVisible();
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
  await page.getByRole('navigation').getByRole('link', { name: 'Imagens' }).click();
  await page.getByLabel('Escolher imagens').setInputFiles('public/icone-192.png');
  await page.getByRole('button', { name: 'Converter imagem' }).click();
  await expect(page.getByRole('button', { name: /Baixar icone/ })).toBeVisible();
  await page.getByRole('navigation').getByRole('link', { name: 'PDF' }).click();
  const pdf = await PDFDocument.create();
  pdf.addPage().drawText('segredo123');
  await page.getByLabel('Escolher PDFs').setInputFiles({ name: 'segredo123.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await pdf.save()) });
  await expect(page.locator('.thumbnail canvas')).toHaveCount(1);
  await page.getByRole('button', { name: 'Gerar PDF' }).click();
  await expect(page.getByText('PDF pronto.')).toBeVisible();

  expect(requests.filter((r) => !/^GET (blob:)?http:\/\/localhost:4173\//.test(r) || r.includes('segredo'))).toEqual([]);
  expect(await page.evaluate(async () => [localStorage.length, sessionStorage.length, document.cookie, (await indexedDB.databases()).map((d) => d.name)])).toEqual([0, 0, '', []]);
  // A CSP impede conexões mesmo que algum código tente.
  expect(await page.evaluate(() => fetch('./index.html').then(() => 'enviou', () => 'bloqueado'))).toBe('bloqueado');
});

test('mantém o texto ao trocar de ferramenta', async ({ page }) => {
  await page.goto('./#/json');
  await page.getByLabel('JSON de entrada').fill('[1]');
  await page.keyboard.press('Alt+Shift+Digit5');
  await expect(page.getByLabel('Texto de entrada')).toBeVisible();
  await page.keyboard.press('Alt+Shift+Digit3');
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
  for (const name of ['Imagens', 'PDF', 'Regex', 'Base64', 'JSON']) {
    await page.getByRole('navigation').getByRole('link', { name, exact: true }).click();
    await expect(page.getByRole('heading', { level: 2 })).toBeVisible();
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

for (const colorScheme of ['light', 'dark'] as const) {
  test(`acessibilidade (WCAG 2.1 AA) no tema ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize({ width: 390, height: 844 });
    const check = async (state: string) => {
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
      expect(violations.map(({ id, nodes }) => [id, nodes.map((node) => node.html)]), state).toEqual([]);
    };
    await page.goto('./');
    await check('início');
    await page.goto('./#/json');
    await page.getByLabel('JSON de entrada').fill('[1,]');
    await expect(page.getByText('Vírgula sobrando')).toBeVisible();
    await check('json com erro');
    await page.goto('./#/regex');
    await page.getByLabel('Expressão regular').fill('(a)|(b)');
    await page.getByLabel('Texto de teste').fill('ab');
    await expect(page.getByText('2 correspondências.')).toBeVisible();
    await check('regex');
    await page.goto('./#/base64');
    await expect(page.getByLabel('Texto de entrada')).toBeVisible();
    await check('base64');
    await page.goto('./#/imagens');
    await page.getByLabel('Escolher imagens').setInputFiles('public/icone-192.png');
    await page.getByRole('button', { name: 'Converter imagem' }).click();
    await expect(page.getByRole('button', { name: /Baixar icone/ })).toBeVisible();
    await check('imagens');
    await page.goto('./#/pdf');
    const pdf = await PDFDocument.create();
    pdf.addPage();
    pdf.addPage();
    await page.getByLabel('Escolher PDFs').setInputFiles({ name: 'a.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await pdf.save()) });
    await page.getByLabel('Página 1', { exact: true }).check();
    await check('pdf');
    await page.keyboard.press('Alt+Shift+H');
    await check('atalhos');
  });
}
