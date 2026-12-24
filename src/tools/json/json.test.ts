import { describe, expect, it } from 'vitest';
import { locate } from '../../lib/locate';
import { losesPrecision, processJson } from './json';

const format = (text: string, indent: string | null = '  ') => {
  const result = processJson(text, indent);
  if (!result.ok) throw new Error(`${result.message} @${result.offset}`);
  return result.output;
};
const fail = (text: string) => {
  const result = processJson(text, null);
  if (result.ok) throw new Error('deveria falhar');
  return result;
};

describe('formatar e minificar', () => {
  it('formata como JSON.stringify', () => {
    const value = { a: 1, b: [true, null, { c: 'x' }], d: {}, e: [], f: [[1], [2]] };
    expect(format(JSON.stringify(value))).toBe(JSON.stringify(value, null, 2));
    expect(format(JSON.stringify(value), '\t')).toBe(JSON.stringify(value, null, '\t'));
    expect(format(JSON.stringify(value, null, 4), null)).toBe(JSON.stringify(value));
  });

  it('preserva números grandes, escapes e chaves repetidas', () => {
    const text = '{"id":12345678901234567890,"id":1.0,"s":"\\u00e9 a  b"}';
    expect(format(text, null)).toBe(text);
  });

  it('aguenta aninhamento profundo', () => {
    const text = '['.repeat(50_000) + ']'.repeat(50_000);
    expect(format(text, null)).toBe(text);
  });
});

describe('posição do erro', () => {
  it.each([
    ['{"a":1,}', 6, 'Vírgula sobrando'],
    ['[1,]', 2, 'Vírgula sobrando'],
    ["{'a':1}", 1, 'aspas duplas'],
    ['{a:1}', 1, 'uma chave entre aspas'],
    ['{"a" 1}', 5, '":"'],
    ['[1 2]', 3, '","'],
    ['[01]', 1, 'zero à esquerda'],
    ['[1.]', 2, 'incompleto'],
    ['[-]', 1, 'dígito'],
    ['[NaN]', 1, '"NaN"'],
    ['["a\nb"]', 3, 'Quebra de linha'],
    ['["\\x"]', 2, 'escape'],
    ['["\\u12"]', 2, 'hexadecimais'],
    ['["abc', 1, 'fechamento'],
    ['{"a":[1,2}', 9, '"}"'],
    ['{"a":1', 0, 'sem fechar'],
    ['// x\n1', 0, 'comentários'],
    ['1 2', 2, 'o fim'],
    ['\uFEFF{}', 0, 'U+FEFF'],
    ['', 0, 'antes de um valor'],
  ])('%j', (text, offset, message) => {
    const error = fail(text);
    expect(error.offset).toBe(offset);
    expect(error.message).toContain(message);
  });

  it('converte para linha e coluna', () => {
    expect(locate('{\n  "a": x\n}', 9)).toMatchObject({ line: 2, column: 8, char: 'x', before: '  "a": ' });
    expect(locate('a\r\nb', 3)).toMatchObject({ line: 2, column: 1 });
    expect(locate('"😀" x', 5)).toMatchObject({ line: 1, column: 5 });
  });
});

describe('perda de precisão', () => {
  it.each(['12345678901234567890', '9007199254740993', '0.12345678901234567890123', '1e400', '1e-400'])('avisa: %s', (n) => {
    expect(losesPrecision(n)).toBe(true);
  });
  it.each(['0', '-0', '0.00', '1.0', '-1.50', '0.1', '1e2', '1E+2', '1e-7', '-5e-3', '9007199254740992', '100000000000000000000000', '1.7976931348623157e308'])(
    'não avisa: %s',
    (n) => expect(losesPrecision(n)).toBe(false),
  );
  it('conta todos, mas detalha só os primeiros', () => {
    const result = processJson(`[${Array(20).fill('1e999')}]`, null);
    expect(result.ok && [result.lossyCount, result.lossy.length]).toEqual([20, 5]);
  });
  it('informa valor lido e posição', () => {
    expect(processJson('[1, 9007199254740993]', null)).toMatchObject({
      lossy: [{ literal: '9007199254740993', readAs: '9007199254740992', offset: 4 }],
    });
  });
});

it('aceita e recusa exatamente o mesmo que JSON.parse em 20 mil textos alterados ao acaso', () => {
  let seed = 7;
  const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
  const samples = ['{"a":[1,-2.5e+3,true],"b":{"c":null,"d":"x\\n\\u00e9"}}', '[[],{},"",0,false]', ' { "k" : "v" } '];
  const alphabet = '{}[]:,"\\/-+.eE0123456789 \n\ttrufalsn\'u';
  for (let n = 0; n < 20_000; n++) {
    let text = samples[random(samples.length)]!;
    for (let k = random(3); k >= 0; k--) {
      const at = random(text.length + 1);
      text = text.slice(0, at) + (random(2) ? alphabet[random(alphabet.length)] : '') + text.slice(at + random(2));
    }
    let expected: { value: unknown } | null = null;
    try {
      expected = { value: JSON.parse(text) };
    } catch { /* inválido */ }
    const result = processJson(text, '  ');
    expect(result.ok, text).toBe(expected !== null);
    if (result.ok) expect(JSON.parse(result.output)).toEqual(expected!.value);
  }
});
