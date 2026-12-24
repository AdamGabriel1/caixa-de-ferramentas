import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { unzipSync } from 'fflate';

test.beforeEach(async ({ page }) => {
  await page.goto('./#/imagens');
});

/** Metade esquerda vermelha, metade direita transparente. */
async function image(page: Page, type: string, width = 400, height = 200) {
  const bytes = await page.evaluate(async ({ type, width, height }) => {
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext('2d')!;
    context.fillStyle = 'red';
    context.fillRect(0, 0, width / 2, height);
    return [...new Uint8Array(await (await canvas.convertToBlob({ type })).arrayBuffer())];
  }, { type, width, height });
  return Buffer.from(bytes);
}
/** Decodifica de novo e devolve dimensões e a cor de um ponto de cada metade. */
function decode(page: Page, bytes: Uint8Array) {
  return page.evaluate(async (data) => {
    const bitmap = await createImageBitmap(new Blob([Uint8Array.from(data)]));
    const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')!;
    context.drawImage(bitmap, 0, 0);
    const at = (x: number) => [...context.getImageData(Math.floor(bitmap.width * x), 5, 1, 1).data];
    return { size: [bitmap.width, bitmap.height], left: at(0.25), right: at(0.75) };
  }, [...bytes]);
}
async function downloaded(page: Page, name: RegExp) {
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name }).click()]);
  return { name: download.suggestedFilename(), bytes: await readFile(await download.path()) };
}
const choose = (page: Page, files: { name: string; buffer: Buffer }[]) =>
  page.getByLabel('Escolher imagens').setInputFiles(files.map((file) => ({ ...file, mimeType: 'image/png' })));

test('converte PNG para JPEG, redimensiona e avisa da transparência', async ({ page }) => {
  await choose(page, [{ name: 'foto.png', buffer: await image(page, 'image/png') }]);
  await expect(page.getByText('PNG, 400 × 200')).toBeVisible();
  await page.getByLabel('Formato').selectOption('JPEG');
  await expect(page.getByText('JPEG não tem transparência.')).toBeVisible();
  await page.getByLabel('Largura máxima (px)').fill('100');
  await page.getByRole('button', { name: 'Converter imagem' }).click();
  const file = await downloaded(page, /Baixar foto.jpg/);
  expect(file.name).toBe('foto.jpg');
  expect([...file.bytes.subarray(0, 2)]).toEqual([0xff, 0xd8]);
  const { size, left, right } = await decode(page, file.bytes);
  expect(size).toEqual([100, 50]);
  expect(left[0]).toBeGreaterThan(240);
  expect(left[1]).toBeLessThan(20);
  expect(Math.min(...right)).toBeGreaterThan(245); // branco opaco
});

test('vários arquivos em ZIP, com nomes repetidos e transparência mantida em WebP', async ({ page }) => {
  await choose(page, [
    { name: 'a.png', buffer: await image(page, 'image/png') },
    { name: 'a.webp', buffer: await image(page, 'image/webp', 60, 30) },
  ]);
  await page.getByLabel('Formato').selectOption('WebP');
  await page.getByRole('button', { name: 'Converter 2 imagens' }).click();
  const zip = await downloaded(page, /Baixar tudo em ZIP/);
  const files = unzipSync(zip.bytes);
  expect(Object.keys(files)).toEqual(['a.webp', 'a (2).webp']);
  expect((await decode(page, files['a.webp']!)).right[3]).toBe(0);
  expect((await decode(page, files['a (2).webp']!)).size).toEqual([60, 30]);
});

test('recusa arquivo inválido e segue com os outros', async ({ page }) => {
  const good = await image(page, 'image/png');
  await choose(page, [
    { name: 'falso.png', buffer: Buffer.from('isto não é imagem') },
    { name: 'cortado.png', buffer: good.subarray(0, 60) },
    { name: 'boa.png', buffer: good },
  ]);
  await expect(page.getByText('falso.png: não é uma imagem JPEG, PNG ou WebP válida.')).toBeVisible();
  await page.getByRole('button', { name: 'Converter 2 imagens' }).click();
  await expect(page.getByText('O arquivo pode estar danificado.')).toBeVisible();
  await expect(page.getByRole('button', { name: /Baixar boa.png/ })).toBeVisible();
});

test('aplica a orientação da câmera e remove os metadados', async ({ page }) => {
  const jpeg = await image(page, 'image/jpeg', 80, 40);
  const tiff = [0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 1, 1, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0]; // orientação 6: girar 90°
  const exif = Buffer.from([0xff, 0xe1, 0, 8 + tiff.length, 0x45, 0x78, 0x69, 0x66, 0, 0, ...tiff]);
  await choose(page, [{ name: 'camera.jpg', buffer: Buffer.concat([jpeg.subarray(0, 2), exif, jpeg.subarray(2)]) }]);
  await page.getByRole('button', { name: 'Converter imagem' }).click();
  const { bytes } = await downloaded(page, /Baixar camera.jpg/);
  expect((await decode(page, bytes)).size).toEqual([40, 80]);
  expect(bytes.includes('Exif')).toBe(false);
});
