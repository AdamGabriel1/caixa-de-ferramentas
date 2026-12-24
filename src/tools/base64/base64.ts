export type Decoded = { ok: true; bytes: Uint8Array<ArrayBuffer> } | { ok: false; message: string; offset?: number };

export function bytesToBase64(bytes: Uint8Array, urlSafe = false): string {
  const parts: string[] = [];
  // Em blocos, porque fromCharCode estoura a pilha com muitos argumentos. Múltiplo de 3 para não gerar "=" no meio.
  const size = 3 * 8192;
  for (let i = 0; i < bytes.length; i += size) {
    parts.push(btoa(String.fromCharCode(...bytes.subarray(i, i + size))));
  }
  const base64 = parts.join('');
  return urlSafe ? base64.replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '') : base64;
}

/** null quando o texto tem um substituto UTF-16 solto, que o TextEncoder trocaria por "�" sem avisar. */
export function textToBytes(text: string): Uint8Array | null {
  return text.isWellFormed() ? new TextEncoder().encode(text) : null;
}

/** Aceita Base64 padrão e URL-safe, com ou sem "=", espaços, quebras de linha e prefixo data:. */
export function base64ToBytes(input: string): Decoded {
  const prefix = /^\s*data:[^,]{0,500};base64,/i.exec(input)?.[0].length ?? 0;
  const body = input.slice(prefix);

  const invalid = /[^A-Za-z0-9+/_=\s-]/u.exec(body);
  if (invalid) {
    return { ok: false, message: `Caractere inválido em Base64: "${invalid[0]}"`, offset: prefix + invalid.index };
  }
  const misplaced = /=(?=\s*[^=\s])/.exec(body);
  if (misplaced) return { ok: false, message: '"=" só pode aparecer no final', offset: prefix + misplaced.index };

  const compact = body.replace(/\s+/g, '');
  const firstPad = compact.indexOf('=');
  const data = firstPad < 0 ? compact : compact.slice(0, firstPad);
  const padding = compact.length - data.length;
  if (data.length % 4 === 1 || (padding > 0 && (padding > 2 || compact.length % 4 !== 0))) {
    return { ok: false, message: 'Tamanho inválido: parece faltar ou sobrar algum caractere' };
  }
  const binary = atob(data.replaceAll('-', '+').replaceAll('_', '/'));
  return { ok: true, bytes: Uint8Array.from(binary, (char) => char.charCodeAt(0)) };
}

/** null quando os bytes não são UTF-8 válido, como em imagens e outros arquivos binários. */
export function bytesToText(bytes: Uint8Array): string | null {
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    return null;
  }
}
