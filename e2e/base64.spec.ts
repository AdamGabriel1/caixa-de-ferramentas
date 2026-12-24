import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Base64' }).click();
});

test('codifica e decodifica texto UTF-8', async ({ page }) => {
  await expect(page.getByText('Base64 não é criptografia.')).toBeVisible();
  await page.getByLabel('Texto de entrada').fill('Olá 😀');
  await expect(page.getByLabel('Base64 gerado')).toHaveValue('T2zDoSDwn5iA');
  await page.keyboard.press('Alt+Shift+S');
  await page.getByLabel('Base64 de entrada').fill('T2zDoSDwn5iA');
  await expect(page.getByLabel('Texto decodificado')).toHaveValue('Olá 😀');
  await page.getByLabel('Base64 de entrada').fill('T2z*');
  await expect(page.getByText('Linha 1, coluna 4.')).toBeVisible();
});

test('arquivo binário volta idêntico', async ({ page }) => {
  const bytes = Buffer.from(Array.from({ length: 300_000 }, (_, i) => (i * 7) % 256));
  await page.getByLabel('Escolher arquivo').setInputFiles({ name: 'foto.bin', mimeType: 'application/octet-stream', buffer: bytes });
  await expect(page.getByText('foto.bin')).toBeVisible();
  await expect(page.getByText('Copiar leva o texto inteiro.')).toBeVisible();
  await page.keyboard.press('Alt+Shift+C');
  await expect(page.getByText('Copiado')).toBeVisible();
  const base64 = await page.evaluate(() => navigator.clipboard.readText());
  expect(base64).toBe(bytes.toString('base64'));

  await page.getByText('Decodificar', { exact: true }).click();
  await page.getByLabel('Base64 de entrada').fill(base64);
  await expect(page.getByText('não é texto UTF-8')).toBeVisible();
  await page.getByLabel('Nome do arquivo').fill('volta.bin');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Baixar arquivo/ }).click()]);
  expect(download.suggestedFilename()).toBe('volta.bin');
  expect((await readFile(await download.path())).equals(bytes)).toBe(true);
});

test('recusa arquivo acima do limite', async ({ page }) => {
  await page.getByLabel('Escolher arquivo').setInputFiles({ name: 'g.bin', mimeType: '', buffer: Buffer.alloc(10 * 1024 ** 2 + 1) });
  await expect(page.getByText('O limite é 10 MB.')).toBeVisible();
});
