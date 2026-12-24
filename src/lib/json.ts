export interface LossyNumber {
  literal: string;
  /** Como o JavaScript leria o número. */
  readAs: string;
  offset: number;
}
export type JsonResult =
  | { ok: true; output: string; lossy: LossyNumber[] }
  | { ok: false; message: string; offset: number };

class JsonError extends Error {
  constructor(message: string, readonly offset: number) {
    super(message);
  }
}

type State = 'value' | 'valueOrEnd' | 'key' | 'keyOrEnd' | 'colon' | 'commaOrEnd' | 'done';

const EXPECTED: Record<State, string> = {
  value: 'um valor',
  valueOrEnd: 'um valor ou ]',
  key: 'uma chave entre aspas duplas',
  keyOrEnd: 'uma chave entre aspas duplas ou }',
  colon: '":" depois da chave',
  commaOrEnd: '"," ou o fechamento',
  done: 'o fim do texto',
};

function show(text: string, i: number): string {
  const char = String.fromCodePoint(text.codePointAt(i)!);
  const code = `U+${char.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`;
  return /[\p{C}\p{Z}]/u.test(char) ? `caractere invisível ${code}` : `"${char}"`;
}

/** Índice logo após a string que começa em `start`. */
function endOfString(text: string, start: number): number {
  for (let i = start + 1; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code === 0x22) return i + 1;
    if (code < 0x20) {
      throw new JsonError(
        code === 0x0a || code === 0x0d
          ? 'Quebra de linha dentro do texto. Feche as aspas ou use \\n'
          : 'Caractere de controle dentro do texto. Use uma sequência de escape, como \\t',
        i,
      );
    }
    if (code === 0x5c) {
      const next = text[i + 1];
      if (next === undefined) break;
      if (next === 'u') {
        if (!/^[0-9a-fA-F]{4}$/.test(text.slice(i + 2, i + 6))) {
          throw new JsonError('\\u precisa de 4 dígitos hexadecimais', i);
        }
        i += 5;
      } else if ('"\\/bfnrt'.includes(next)) {
        i++;
      } else {
        throw new JsonError(`Sequência de escape inválida: \\${String.fromCodePoint(text.codePointAt(i + 1)!)}`, i);
      }
    }
  }
  throw new JsonError('Texto sem aspas de fechamento', start);
}

/** Forma canônica "dígitos + expoente", para comparar números escritos de jeitos diferentes. */
function canonical(literal: string): string {
  const [mantissa = '', exponent = '0'] = literal.replace(/^-/, '').split(/[eE]/);
  const [integer = '', fraction = ''] = mantissa.split('.');
  const digits = integer + fraction;
  let start = 0;
  let end = digits.length;
  while (start < end && digits[start] === '0') start++;
  while (end > start && digits[end - 1] === '0') end--;
  if (start === end) return '0';
  return `${digits.slice(start, end)}e${Number(exponent) - fraction.length + digits.length - end}`;
}

export function losesPrecision(literal: string): boolean {
  const value = Number(literal);
  return !Number.isFinite(value) || canonical(literal) !== canonical(String(value));
}

/**
 * Valida JSON (RFC 8259) e reescreve só os espaços. Números e textos saem como foram escritos,
 * então formatar não perde precisão nem chaves repetidas, ao contrário de JSON.parse + stringify.
 * `indent` null minifica.
 */
export function processJson(text: string, indent: string | null): JsonResult {
  try {
    return scan(text, indent);
  } catch (error) {
    if (error instanceof JsonError) return { ok: false, message: error.message, offset: error.offset };
    throw error;
  }
}

function scan(text: string, indent: string | null): JsonResult {
  const out: string[] = [];
  const lossy: LossyNumber[] = [];
  const stack: { close: '}' | ']'; offset: number }[] = [];
  const space = /[ \t\n\r]*/y;
  const number = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
  let state: State = 'value';
  let lastComma = 0;
  let i = 0;

  const breakLine = () => {
    if (indent !== null) out.push('\n', indent.repeat(stack.length));
  };
  const afterValue = (): State => (stack.length ? 'commaOrEnd' : 'done');

  for (;;) {
    space.lastIndex = i;
    space.exec(text);
    i = space.lastIndex;

    if (i >= text.length) {
      if (state === 'done') return { ok: true, output: out.join(''), lossy };
      const open = stack.at(-1);
      throw new JsonError(
        open
          ? `O texto terminou sem fechar ${open.close === '}' ? 'o objeto {' : 'a lista ['}. Era esperado ${EXPECTED[state]}`
          : 'O texto terminou antes de um valor',
        open && state === 'commaOrEnd' ? open.offset : text.length,
      );
    }

    const char = text[i]!;

    if (char === '}' || char === ']') {
      const open = stack.at(-1);
      if (open?.close === char && (state === 'commaOrEnd' || state === 'keyOrEnd' || state === 'valueOrEnd')) {
        stack.pop();
        if (state === 'commaOrEnd') breakLine();
        out.push(char);
        state = afterValue();
        i++;
        continue;
      }
      if (open?.close === char && (state === 'key' || (state === 'value' && char === ']'))) {
        throw new JsonError(`Vírgula sobrando antes de ${char}`, lastComma);
      }
    }

    if (char === '/' && (text[i + 1] === '/' || text[i + 1] === '*')) {
      throw new JsonError('JSON não aceita comentários', i);
    }

    switch (state) {
      case 'colon':
        if (char !== ':') break;
        out.push(indent === null ? ':' : ': ');
        state = 'value';
        i++;
        continue;

      case 'commaOrEnd':
        if (char !== ',') break;
        out.push(',');
        breakLine();
        lastComma = i++;
        state = stack.at(-1)!.close === '}' ? 'key' : 'value';
        continue;

      case 'key':
      case 'keyOrEnd': {
        if (char === "'") throw new JsonError('Use aspas duplas em vez de aspas simples', i);
        if (char !== '"') break;
        const end = endOfString(text, i);
        if (state === 'keyOrEnd') breakLine();
        out.push(text.slice(i, end));
        i = end;
        state = 'colon';
        continue;
      }

      case 'value':
      case 'valueOrEnd': {
        if (char === "'") throw new JsonError('Use aspas duplas em vez de aspas simples', i);
        const first = state === 'valueOrEnd';
        if (char === '{' || char === '[') {
          if (first) breakLine();
          out.push(char);
          stack.push({ close: char === '{' ? '}' : ']', offset: i++ });
          state = char === '{' ? 'keyOrEnd' : 'valueOrEnd';
          continue;
        }
        let end = i;
        if (char === '"') {
          end = endOfString(text, i);
        } else if (char === '-' || (char >= '0' && char <= '9')) {
          number.lastIndex = i;
          const literal = number.exec(text)?.[0];
          if (!literal) throw new JsonError('Depois de "-" é preciso um dígito', i);
          end = i + literal.length;
          if (/^-?0$/.test(literal) && /\d/.test(text[end] ?? '')) {
            throw new JsonError('Números não podem começar com zero à esquerda', i);
          }
          if (/[.eE]/.test(text[end] ?? '')) throw new JsonError('Número incompleto: faltam dígitos', end);
          if (losesPrecision(literal)) lossy.push({ literal, readAs: String(Number(literal)), offset: i });
        } else {
          const word = /^[\p{L}\p{N}_$]+/u.exec(text.slice(i, i + 40))?.[0];
          if (!word) break;
          if (word !== 'true' && word !== 'false' && word !== 'null') {
            throw new JsonError(`"${word}" não é um valor JSON. Textos precisam de aspas duplas`, i);
          }
          end = i + word.length;
        }
        if (first) breakLine();
        out.push(text.slice(i, end));
        i = end;
        state = afterValue();
        continue;
      }
    }
    throw new JsonError(`Encontrado ${show(text, i)}, mas era esperado ${EXPECTED[state]}`, i);
  }
}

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
