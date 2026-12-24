import { existsSync } from 'node:fs';
import { expect, it } from 'vitest';
import { searchTools, TOOLS } from './registry';

it('cada ferramenta tem endereço único e pasta própria', () => {
  expect(new Set(TOOLS.map((tool) => tool.id)).size).toBe(TOOLS.length);
  for (const { id } of TOOLS) {
    expect(id).toMatch(/^[a-z0-9-]+$/);
    expect(existsSync(`src/tools/${id}/index.tsx`), id).toBe(true);
  }
});

it('atalhos das ferramentas não colidem com os gerais', () => {
  for (const { id, shortcuts } of TOOLS) {
    const keys = shortcuts.map(([key]) => key);
    expect(new Set([...keys, 'P', 'D', 'H']).size, id).toBe(keys.length + 3);
  }
});

it('busca sem acentos e por palavras-chave', () => {
  const ids = (query: string) => searchTools(query).map((tool) => tool.id);
  expect(ids('EXPRESSÃO')).toEqual(['regex']);
  expect(ids('posicao json')).toEqual(['json']);
  expect(ids('')).toHaveLength(TOOLS.length);
  expect(ids('zzz')).toEqual([]);
});
