export interface RegexJob {
  pattern: string;
  flags: string;
  text: string;
}
/** Início e fim no texto, ou null para um grupo que não participou. A posição 0 é a correspondência inteira. */
export type Range = readonly [start: number, end: number] | null;
export type RegexResult =
  | { ok: true; matches: Range[][]; truncated: boolean }
  | { ok: false; message: string };

export const MAX_MATCHES = 1000;
const MAX_RANGES = 20_000;

/** Devolve só posições: copiar os trechos capturados entre threads poderia multiplicar a memória. */
export function runRegex({ pattern, flags, text }: RegexJob): RegexResult {
  let regex: RegExp;
  try {
    regex = new RegExp(pattern, `${flags}d`);
  } catch (error) {
    return { ok: false, message: `Expressão inválida. Detalhe do navegador: ${(error as Error).message}` };
  }
  const matches: Range[][] = [];
  let ranges = 0;
  const first = regex.global ? null : regex.exec(text);
  for (const match of regex.global ? text.matchAll(regex) : first ? [first] : []) {
    if (matches.length >= MAX_MATCHES || ranges >= MAX_RANGES) return { ok: true, matches, truncated: true };
    // Array.from também percorre as posições vazias (undefined).
    const found = Array.from(match.indices!, (range) => range ?? null);
    ranges += found.length;
    matches.push(found);
  }
  return { ok: true, matches, truncated: false };
}

/** Nome de cada grupo de captura, na ordem. null para grupos sem nome. Supõe um padrão já aceito por RegExp. */
export function groupNames(pattern: string): (string | null)[] {
  const names: (string | null)[] = [];
  let inClass = false;
  for (let i = 0; i < pattern.length; i++) {
    const char = pattern[i];
    if (char === '\\') i++;
    else if (char === '[') inClass = true;
    else if (char === ']') inClass = false;
    else if (char === '(' && !inClass) {
      const named = /^\(\?<([^=!>][^>]*)>/.exec(pattern.slice(i, i + 200));
      if (named) names.push(named[1]!);
      else if (pattern[i + 1] !== '?') names.push(null);
    }
  }
  return names;
}
