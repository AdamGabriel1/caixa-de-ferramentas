import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { unzipSync } from 'fflate';
import { PDFDocument } from 'pdf-lib';

let errors: string[];
test.beforeEach(async ({ page }) => {
  errors = [];
  page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
  await page.goto('./#/pdf');
});

/** Cada página tem uma largura diferente, para ser reconhecida no resultado. */
async function pdf(...widths: number[]) {
  const document = await PDFDocument.create();
  for (const width of widths) document.addPage([width, 300]).drawText(String(width), { size: 60, x: 20, y: 100 });
  return Buffer.from(await document.save());
}
const choose = (page: Page, files: Record<string, Buffer>) =>
  page.getByLabel('Escolher PDFs').setInputFiles(Object.entries(files).map(([name, buffer]) => ({ name, buffer, mimeType: 'application/pdf' })));
async function downloaded(page: Page, name: RegExp) {
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name }).click()]);
  return { name: download.suggestedFilename(), bytes: await readFile(await download.path()) };
}
const describePages = async (bytes: Uint8Array) =>
  (await PDFDocument.load(bytes)).getPages().map((page) => [page.getWidth(), page.getRotation().angle]);

test('junta, reordena, gira, exclui e desfaz', async ({ page }) => {
  await choose(page, { 'a.pdf': await pdf(201, 202, 203), 'b.pdf': await pdf(301) });
  await expect(page.getByText('4 páginas')).toBeVisible();
  await expect(page.locator('.thumbnail canvas')).toHaveCount(4);

  await page.getByRole('button', { name: 'Mover página 4 para antes' }).click(); // 201 202 301 203
  await page.getByLabel('Página 1', { exact: true }).check();
  await page.getByRole('button', { name: 'Girar' }).click();
  await page.getByLabel('Nova posição').fill('4');
  await page.getByRole('button', { name: 'Mover para', exact: true }).click(); // 202 301 203 201
  await page.getByRole('button', { name: 'Excluir' }).click();
  await expect(page.getByText('3 páginas')).toBeVisible();
  await page.getByRole('button', { name: 'Desfazer' }).click();
  await page.getByLabel('Página 3', { exact: true }).check();
  await page.getByRole('button', { name: 'Excluir' }).click(); // 202 301 201

  await page.getByRole('button', { name: 'Gerar PDF' }).click();
  const file = await downloaded(page, /Baixar documento-novo.pdf/);
  expect(await describePages(file.bytes)).toEqual([[202, 0], [301, 0], [201, 90]]);
  expect(errors).toEqual([]);
});

test('a prévia mostra o conteúdo da página, já girado', async ({ page }) => {
  await choose(page, { 'a.pdf': await pdf(200) });
  const canvas = page.locator('.thumbnail canvas');
  const look = () => canvas.evaluate((el: HTMLCanvasElement) => {
    const { data } = el.getContext('2d')!.getImageData(0, 0, el.width, el.height);
    let dark = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i]! < 100) dark++;
    return { tall: el.height > el.width, hasText: dark > 50 };
  });
  await expect.poll(look).toEqual({ tall: true, hasText: true });
  await page.getByRole('button', { name: 'Marcar todas' }).click();
  await page.getByRole('button', { name: 'Girar' }).click();
  await expect.poll(look).toEqual({ tall: false, hasText: true });
  expect(errors).toEqual([]);
});

test('divide por intervalos em ZIP', async ({ page }) => {
  await choose(page, { 'livro.pdf': await pdf(201, 202, 203) });
  await page.getByLabel('Como gerar').selectOption('Dividir por intervalos');
  await page.getByLabel('Intervalos, um PDF para cada').fill('1-2, 9');
  await page.getByRole('button', { name: 'Gerar PDF' }).click();
  await expect(page.getByText('"9" está fora do documento, que tem 3 páginas.')).toBeVisible();
  await page.getByLabel('Intervalos, um PDF para cada').fill('1-2, 3');
  await page.getByRole('button', { name: 'Gerar PDF' }).click();
  await expect(page.getByText('2 PDFs prontos.')).toBeVisible();
  const files = unzipSync((await downloaded(page, /Baixar tudo em ZIP/)).bytes);
  expect(Object.keys(files)).toEqual(['livro-1.pdf', 'livro-2.pdf']);
  expect(await describePages(files['livro-1.pdf']!)).toEqual([[201, 0], [202, 0]]);
});

test('explica arquivos protegidos e inválidos e segue com os outros', async ({ page }) => {
  await choose(page, {
    'banco.pdf': await readFile('e2e/fixtures/protegido.pdf'),
    'falso.pdf': Buffer.from('texto'),
    'bom.pdf': await pdf(200),
  });
  await expect(page.getByText('banco.pdf: O PDF está protegido por senha')).toBeVisible();
  await expect(page.getByText('falso.pdf: Não é um arquivo PDF.')).toBeVisible();
  await expect(page.getByText('1 página', { exact: true })).toBeVisible();
});
