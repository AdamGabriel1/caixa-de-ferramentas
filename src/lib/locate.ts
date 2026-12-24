/** Linha e coluna a partir de 1. A coluna conta caracteres, e um emoji simples vale um. */
export function locate(text: string, offset: number) {
  const before = text.slice(0, offset).split(/\r\n|\r|\n/);
  const lineStart = before.at(-1)!;
  const after = /^[^\r\n]*/.exec(text.slice(offset))![0];
  const char = after ? String.fromCodePoint(after.codePointAt(0)!) : '';
  return {
    line: before.length,
    column: [...lineStart].length + 1,
    before: [...lineStart.slice(-80)].slice(-40).join(''),
    char,
    after: [...after.slice(char.length, char.length + 80)].slice(0, 40).join(''),
  };
}
