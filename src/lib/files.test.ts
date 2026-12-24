import { expect, it } from 'vitest';
import { formatSize, uniqueNames, withoutExtension } from './files';

it('numera nomes repetidos sem criar novas repetições', () => {
  expect(uniqueNames(['a.jpg', 'A.jpg', 'a (2).jpg', 'a.jpg', 'sem'])).toEqual(['a.jpg', 'A (2).jpg', 'a (2) (2).jpg', 'a (3).jpg', 'sem']);
});
it('mostra tamanhos', () => {
  expect([1, 1023, 1536, 10 * 1024 ** 2].map(formatSize)).toEqual(['1 byte', '1023 bytes', '1,5 KB', '10 MB']);
});
it('tira a extensão', () => {
  expect(['a.b.png', '.env', 'x'].map(withoutExtension)).toEqual(['a.b', '.env', 'x']);
});
