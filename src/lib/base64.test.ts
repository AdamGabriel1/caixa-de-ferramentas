import { describe, expect, it } from 'vitest';
import { base64ToBytes, bytesToBase64, bytesToText, textToBytes } from './base64';

const decode = (text: string) => {
  const result = base64ToBytes(text);
  if (!result.ok) throw new Error(result.message);
  return result.bytes;
};

describe('Base64', () => {
  it.each(['', 'a', 'ab', 'abc', 'Olá, Maués! 😀 日本', '\uFEFFcom BOM', 'linha\r\nlinha'])('texto UTF-8 %j', (text) => {
    const bytes = textToBytes(text)!;
    expect(bytesToBase64(bytes)).toBe(Buffer.from(text).toString('base64'));
    expect(bytesToBase64(bytes, true)).toBe(Buffer.from(text).toString('base64url'));
    expect(bytesToText(decode(bytesToBase64(bytes)))).toBe(text);
    expect(bytesToText(decode(bytesToBase64(bytes, true)))).toBe(text);
  });

  it('bytes de arquivo, em mais de um bloco', () => {
    const bytes = Uint8Array.from({ length: 100_001 }, (_, i) => (i * 31) % 256);
    const base64 = bytesToBase64(bytes);
    expect(base64).toBe(Buffer.from(bytes).toString('base64'));
    expect(decode(base64)).toEqual(bytes);
  });

  it('aceita quebras de linha e prefixo data:', () => {
    expect(bytesToText(decode('  T2\nzD oQ = =\n'))).toBe('Olá');
    expect(bytesToText(decode('data:text/plain;charset=utf-8;base64,T2zDoQ=='))).toBe('Olá');
  });

  it.each([
    ['T2z*', 3],
    ['T2zç', 3],
    ['T2=zDo', 2],
    ['data:;base64,T2z*', 16],
    ['A', undefined],
    ['T2zDoQ=', undefined],
    ['T2zD====', undefined],
  ])('recusa %j', (text, offset) => {
    const result = base64ToBytes(text);
    expect(result.ok).toBe(false);
    expect((result as { offset?: number }).offset).toBe(offset);
  });

  it('reconhece o que não é texto', () => {
    expect(bytesToText(new Uint8Array([0xff, 0xd8, 0xff]))).toBeNull();
    expect(textToBytes('\uD83D')).toBeNull();
  });
});
