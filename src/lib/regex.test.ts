import { describe, expect, it } from 'vitest';
import { groupNames, MAX_MATCHES, runRegex } from './regex';

const run = (pattern: string, flags: string, text: string) => {
  const result = runRegex({ pattern, flags, text });
  if (!result.ok) throw new Error(result.message);
  return result;
};

describe('runRegex', () => {
  it('devolve posições de correspondências e grupos', () => {
    expect(run('(\\w)(\\d)?', 'g', 'a1 b').matches).toEqual([
      [[0, 2], [0, 1], [1, 2]],
      [[3, 4], [3, 4], null],
    ]);
  });
  it('sem g, para na primeira', () => {
    expect(run('a', '', 'aaa').matches).toEqual([[[0, 1]]]);
    expect(run('x', '', 'aaa').matches).toEqual([]);
  });
  it('avança em correspondências vazias', () => {
    expect(run('', 'g', 'ab').matches).toEqual([[[0, 0]], [[1, 1]], [[2, 2]]]);
  });
  it('corta no limite', () => {
    const result = run('a', 'g', 'a'.repeat(MAX_MATCHES + 1));
    expect(result.matches).toHaveLength(MAX_MATCHES);
    expect(result.truncated).toBe(true);
    expect(run('a', 'g', 'a'.repeat(MAX_MATCHES)).truncated).toBe(false);
  });
  it('devolve erro em padrão inválido', () => {
    expect(runRegex({ pattern: '(', flags: '', text: '' }).ok).toBe(false);
  });
});

it.each([
  ['(a)(?<ano>\\d)(?:x)(?=y)(?!z)(?<=w)(?<!q)', '', [null, 'ano']],
  ['\\((b)[(](c)[\\](]', '', [null, null]],
  ['[[\\(]a](?<x>.)', 'v', ['x']],
  ['[[(](?<x>.)', '', ['x']],
])('groupNames %s', (pattern, flags, expected) => {
  expect(groupNames(pattern)).toEqual(expected);
  expect(new RegExp(`${pattern}|`, flags).exec('')!.length - 1).toBe(expected.length);
});
