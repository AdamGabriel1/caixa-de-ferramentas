import { formatSize, uniqueNames, withoutExtension } from '../../lib/files';
import { UserError } from '../../lib/workerHost';
import { readImageHeader, type ImageInfo, type ImageType } from './header';

export const MAX_FILE_BYTES = 50 * 1024 ** 2;
export const MAX_FILES = 50;
export const MAX_MEGAPIXELS = 60;

export interface Options {
  format: 'original' | ImageType;
  /** 1 a 100. Vale para JPEG e WebP. */
  quality: number;
  maxWidth: number | null;
  maxHeight: number | null;
}
export interface Converted {
  blob: Blob;
  width: number;
  height: number;
}
export type JobInput = { files: { id: number; file: File; type: ImageType }[]; options: Options };
export type JobProgress = { id: number; result: Converted | { error: string } };

const EXTENSIONS: Record<ImageType, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
export const FORMAT_NAMES: Record<ImageType, string> = { 'image/jpeg': 'JPEG', 'image/png': 'PNG', 'image/webp': 'WebP' };

export async function inspectImage(file: File): Promise<ImageInfo> {
  if (file.size === 0) throw new UserError(`${file.name}: o arquivo está vazio.`);
  if (file.size > MAX_FILE_BYTES) {
    throw new UserError(`${file.name}: tem ${formatSize(file.size)}. O limite é ${formatSize(MAX_FILE_BYTES)} por imagem.`);
  }
  const head = 1024 ** 2;
  let info = readImageHeader(new Uint8Array(await file.slice(0, head).arrayBuffer()));
  // Metadados grandes podem empurrar as dimensões do JPEG para além do primeiro 1 MB.
  if (!info && file.size > head) info = readImageHeader(new Uint8Array(await file.arrayBuffer()));
  if (!info) throw new UserError(`${file.name}: não é uma imagem JPEG, PNG ou WebP válida.`);
  const megapixels = (info.width * info.height) / 1e6;
  if (megapixels > MAX_MEGAPIXELS) {
    throw new UserError(`${file.name}: tem ${Math.round(megapixels).toLocaleString('pt-BR')} megapixels. O limite é ${MAX_MEGAPIXELS}.`);
  }
  return info;
}

/** Reduz para caber nos limites, mantendo a proporção. Nunca amplia. */
export function fit(width: number, height: number, maxWidth: number | null, maxHeight: number | null) {
  const scale = Math.min(1, (maxWidth ?? Infinity) / width, (maxHeight ?? Infinity) / height);
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

export function outputNames(files: { name: string; type: string }[]): string[] {
  return uniqueNames(files.map(({ name, type }) => `${withoutExtension(name)}.${EXTENSIONS[type as ImageType]}`));
}
