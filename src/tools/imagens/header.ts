export type ImageType = 'image/jpeg' | 'image/png' | 'image/webp';
export interface ImageInfo {
  type: ImageType;
  width: number;
  height: number;
  animated: boolean;
}

/**
 * Lê tipo e dimensões do cabeçalho, sem decodificar. Serve para recusar arquivos inválidos
 * e imagens gigantes antes que ocupem a memória. null se não for JPEG, PNG ou WebP.
 */
export function readImageHeader(bytes: Uint8Array): ImageInfo | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const ascii = (at: number, length: number) => String.fromCharCode(...bytes.subarray(at, at + length));
  try {
    const info = readPng(view, ascii) ?? readJpeg(view) ?? readWebp(view, ascii);
    return info && info.width > 0 && info.height > 0 ? info : null;
  } catch (error) {
    if (error instanceof RangeError) return null; // cabeçalho cortado
    throw error;
  }
}

type Ascii = (at: number, length: number) => string;

function readPng(view: DataView, ascii: Ascii): ImageInfo | null {
  if (view.getUint32(0) !== 0x89504e47 || view.getUint32(4) !== 0x0d0a1a0a || ascii(12, 4) !== 'IHDR') return null;
  let animated = false;
  for (let at = 8; at + 8 <= view.byteLength; at += 12 + view.getUint32(at)) {
    const chunk = ascii(at + 4, 4);
    if (chunk === 'acTL') animated = true;
    if (chunk === 'acTL' || chunk === 'IDAT') break;
  }
  return { type: 'image/png', width: view.getUint32(16), height: view.getUint32(20), animated };
}

function readJpeg(view: DataView): ImageInfo | null {
  if (view.getUint16(0) !== 0xffd8) return null;
  let at = 2;
  for (;;) {
    if (view.getUint8(at) !== 0xff) return null;
    const marker = view.getUint8(at + 1);
    if (marker === 0xff) {
      at++; // preenchimento
      continue;
    }
    // SOF0 a SOF15, exceto DHT (C4), JPG (C8) e DAC (CC), que usam a mesma faixa.
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { type: 'image/jpeg', height: view.getUint16(at + 5), width: view.getUint16(at + 7), animated: false };
    }
    if (marker === 0xda || marker === 0xd9) return null;
    at += 2 + view.getUint16(at + 2);
  }
}

function readWebp(view: DataView, ascii: Ascii): ImageInfo | null {
  if (ascii(0, 4) !== 'RIFF' || ascii(8, 4) !== 'WEBP') return null;
  const uint24 = (at: number) => view.getUint16(at, true) | (view.getUint8(at + 2) << 16);
  const type = 'image/webp';
  switch (ascii(12, 4)) {
    case 'VP8 ':
      return { type, width: view.getUint16(26, true) & 0x3fff, height: view.getUint16(28, true) & 0x3fff, animated: false };
    case 'VP8L': {
      const bits = view.getUint32(21, true);
      return { type, width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1, animated: false };
    }
    case 'VP8X':
      return { type, width: uint24(24) + 1, height: uint24(27) + 1, animated: (view.getUint8(20) & 2) !== 0 };
    default:
      return null;
  }
}
