import { expect, it } from 'vitest';
import { readImageHeader } from './header';
import { fit, inspectImage, outputNames } from './options';

const bytes = (...parts: (string | number[])[]) =>
  Uint8Array.from(parts.flatMap((part) => (typeof part === 'string' ? [...part].map((c) => c.charCodeAt(0)) : part)));
const png = (width: number[], ...rest: (string | number[])[]) =>
  bytes([0x89], 'PNG\r\n\x1a\n', [0, 0, 0, 13], 'IHDR', width, [0, 0, 0, 5, 8, 6, 0, 0, 0, 0, 0, 0, 0], ...rest);

it('lê PNG e reconhece animação', () => {
  expect(readImageHeader(png([0, 0, 1, 0], [0, 0, 0, 0], 'IDAT'))).toEqual({ type: 'image/png', width: 256, height: 5, animated: false });
  expect(readImageHeader(png([0, 0, 1, 0], [0, 0, 0, 0], 'acTL'))?.animated).toBe(true);
});
it('lê JPEG depois de metadados e tabelas', () => {
  const jpeg = bytes([0xff, 0xd8, 0xff, 0xe1, 0, 4, 1, 2, 0xff, 0xc4, 0, 3, 0, 0xff, 0xff, 0xc2, 0, 17, 8, 0, 20, 0, 10]);
  expect(readImageHeader(jpeg)).toEqual({ type: 'image/jpeg', width: 10, height: 20, animated: false });
});
it('lê os três tipos de WebP', () => {
  const webp = (kind: string, ...data: number[]) => bytes('RIFF', [0, 0, 0, 0], 'WEBP', kind, [0, 0, 0, 0], data);
  expect(readImageHeader(webp('VP8 ', 0, 0, 0, 0x9d, 1, 0x2a, 10, 0, 20, 0))).toMatchObject({ width: 10, height: 20 });
  expect(readImageHeader(webp('VP8L', 0x2f, 9, 0xc0, 4, 0))).toMatchObject({ width: 10, height: 20 });
  expect(readImageHeader(webp('VP8X', 2, 0, 0, 0, 9, 0, 0, 19, 0, 0))).toMatchObject({ width: 10, height: 20, animated: true });
});
it.each([[new Uint8Array()], [bytes('GIF89a0000000000')], [bytes([0xff, 0xd8, 0xff])], [bytes([0xff, 0xd8, 1, 2, 3, 4, 5, 6])], [bytes('RIFF0000WEBP')]])(
  'recusa cabeçalho inválido %#',
  (data) => expect(readImageHeader(data)).toBeNull(),
);

it('recusa arquivos com mensagem clara', async () => {
  await expect(inspectImage(new File([], 'a.png'))).rejects.toThrow('a.png: o arquivo está vazio');
  await expect(inspectImage(new File(['texto'], 'a.png'))).rejects.toThrow('não é uma imagem');
  // 65536 x 5000: poucos bytes, mas 328 megapixels depois de decodificar.
  const bomb = png([0, 1, 0, 0]);
  bomb.set([0, 0, 0x13, 0x88], 20);
  await expect(inspectImage(new File([bomb], 'b.png'))).rejects.toThrow('328 megapixels');
});

it('redimensiona sem deformar nem ampliar', () => {
  expect(fit(4000, 3000, 1000, null)).toEqual({ width: 1000, height: 750 });
  expect(fit(4000, 3000, 1000, 300)).toEqual({ width: 400, height: 300 });
  expect(fit(100, 50, 1000, 1000)).toEqual({ width: 100, height: 50 });
  expect(fit(5000, 1, 10, null)).toEqual({ width: 10, height: 1 });
});
it('nomeia pela extensão de saída, sem repetir', () => {
  expect(outputNames([{ name: 'a.png', type: 'image/jpeg' }, { name: 'a.webp', type: 'image/jpeg' }])).toEqual(['a.jpg', 'a (2).jpg']);
});
