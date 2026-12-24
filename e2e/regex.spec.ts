import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('./#/regex');
});

test('destaca correspondências e lista grupos', async ({ page }) => {
  await page.getByLabel('Expressão regular').fill('(?<ano>\\d{4})-(\\d{2})(x)?');
  await page.getByLabel('Texto de teste').fill('de 2025-01 a 2026-12');
  await expect(page.getByText('2 correspondências.')).toBeVisible();
  await expect(page.locator('pre mark')).toHaveText(['2025-01', '2026-12']);
  await expect(page.getByRole('row', { name: 'Grupo 1: ano 13 a 17 2026' })).toBeVisible();
  await expect(page.getByText('não participou')).toHaveCount(2);

  await page.getByLabel('todas as ocorrências').uncheck();
  await expect(page.locator('pre mark')).toHaveText(['2025-01']);
});

test('interrompe regex lenta sem travar a página e volta a funcionar', async ({ page }) => {
  await page.getByLabel('Texto de teste').fill(`${'a'.repeat(40)}!`);
  await page.getByLabel('Expressão regular').fill('^(a+)+$');
  await page.waitForTimeout(500); // regex já em execução
  const longestFrame = await page.evaluate(async () => {
    let longest = 0;
    for (let i = 0, last = performance.now(); i < 15; i++) {
      await new Promise(requestAnimationFrame);
      longest = Math.max(longest, performance.now() - last);
      last = performance.now();
    }
    return longest;
  });
  expect(longestFrame).toBeLessThan(200);
  await expect(page.getByText('Interrompida após 1 segundo.')).toBeVisible();
  await page.getByLabel('Expressão regular').fill('a+');
  await expect(page.getByText('1 correspondência.')).toBeVisible();
});

test('mostra o texto como texto, sem interpretar HTML', async ({ page }) => {
  await page.getByLabel('Expressão regular').fill('<img[^>]*>');
  await page.getByLabel('Texto de teste').fill('<img src=x onerror="document.title=1">');
  await expect(page.locator('pre mark')).toHaveText('<img src=x onerror="document.title=1">');
  await expect(page.locator('main img')).toHaveCount(0);
});

test('informa padrão inválido', async ({ page }) => {
  await page.getByLabel('Expressão regular').fill('(');
  await expect(page.getByText('Invalid regular expression')).toBeVisible();
});
