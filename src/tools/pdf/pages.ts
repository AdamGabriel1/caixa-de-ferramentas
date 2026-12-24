import { UserError } from '../../lib/workerHost';

export const MAX_TOTAL_BYTES = 100 * 1024 ** 2;
export const MAX_PAGES = 1000;

/** Leva os itens escolhidos, na ordem atual, para que o primeiro fique na posição pedida (a partir de 1). */
export function moveItems<T extends { id: number }>(items: T[], ids: ReadonlySet<number>, position: number): T[] {
  const moving = items.filter((item) => ids.has(item.id));
  const rest = items.filter((item) => !ids.has(item.id));
  rest.splice(Math.max(0, Math.min(rest.length, position - 1)), 0, ...moving);
  return rest;
}

/** "1-3, 5, 8-" vira [[0,1,2],[4],[7,...]]. Cada intervalo gera um arquivo. */
export function parseRanges(text: string, total: number): number[][] {
  const parts = text.split(/[,;]/).map((part) => part.trim()).filter(Boolean);
  if (!parts.length) throw new UserError('Informe os intervalos, por exemplo: 1-3, 4-6, 7.');
  return parts.map((part) => {
    const match = /^(\d+)(?:\s*-\s*(\d*))?$/.exec(part);
    if (!match) throw new UserError(`"${part}" não é um intervalo. Use, por exemplo: 1-3, 4-6, 7.`);
    const start = Number(match[1]);
    const end = match[2] === undefined ? start : match[2] === '' ? total : Number(match[2]);
    if (start < 1 || end > total || start > total) throw new UserError(`"${part}" está fora do documento, que tem ${total} ${total === 1 ? 'página' : 'páginas'}.`);
    if (start > end) throw new UserError(`"${part}" está invertido: o começo deve vir antes do fim.`);
    return Array.from({ length: end - start + 1 }, (_, i) => start - 1 + i);
  });
}
