import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('./#/json');
});

test('formata, minifica e copia', async ({ page }) => {
  await page.getByLabel('JSON de entrada').fill('{"id":12345678901234567890}');
  await expect(page.getByLabel('JSON formatado')).toHaveValue('{\n  "id": 12345678901234567890\n}');
  await expect(page.getByText('Um número pode perder precisão.')).toBeVisible();
  await expect(page.getByText('12345678901234567000')).toBeVisible();

  await page.keyboard.press('Alt+Shift+M');
  await expect(page.getByLabel('JSON minificado')).toHaveValue('{"id":12345678901234567890}');
  await page.keyboard.press('Alt+Shift+C');
  await expect(page.getByText('Copiado')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('{"id":12345678901234567890}');
});

test('mostra a posição do erro e leva até ela', async ({ page }) => {
  const input = page.getByLabel('JSON de entrada');
  await input.fill('{\n  "a": 1,\n}');
  await expect(page.getByText('Linha 2, coluna 9.')).toBeVisible();
  await page.getByRole('button', { name: 'Ir para o erro' }).click();
  expect(await input.evaluate((el: HTMLTextAreaElement) => [el.selectionStart, el.selectionEnd])).toEqual([10, 11]);
});

test('limpa pelo atalho e abre a ajuda', async ({ page }) => {
  const input = page.getByLabel('JSON de entrada');
  await input.fill('[1]');
  await page.keyboard.press('Alt+Shift+X');
  await expect(input).toHaveValue('');
  await expect(input).toBeFocused();
  await page.keyboard.press('Alt+Shift+H');
  await expect(page.getByRole('dialog', { name: 'Atalhos de teclado' })).toBeVisible();
});

test('JSON de vários megabytes não trava a página', async ({ page }) => {
  test.slow(); // em máquinas de 2 núcleos, passa dos limites padrão
  const text = JSON.stringify(Array(60_000).fill({ id: 12345, nome: 'Fulano de Tal', tags: ['a', 'b'], ativo: true }));
  await page.getByLabel('JSON de entrada').fill(text);
  await expect(page.getByText('JSON válido.')).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText('Copiar leva o texto inteiro.')).toBeVisible();
  await page.keyboard.press('Alt+Shift+C');
  await expect(page.getByText('Copiado')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(JSON.stringify(JSON.parse(text), null, 2));
});
