import { zipSync } from 'fflate';
import { serve } from './workerHost';

export type ZipInput = { name: string; blob: Blob }[];

serve(async (files: ZipInput) => {
  const entries: Record<string, Uint8Array> = {};
  for (const { name, blob } of files) entries[name] = new Uint8Array(await blob.arrayBuffer());
  // Sem compressão: imagens e PDFs já são comprimidos.
  return new Blob([zipSync(entries, { level: 0 }) as Uint8Array<ArrayBuffer>], { type: 'application/zip' });
});
