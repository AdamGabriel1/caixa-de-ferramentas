import { locate } from '../../lib/locate';
import { serve, UserError } from '../../lib/workerHost';
import { base64ToBytes, bytesToBase64, bytesToText, textToBytes } from './base64';

export type Base64Job = { kind: 'encode'; source: string | File; urlSafe: boolean } | { kind: 'decode'; source: string };
/** `blob` só existe ao decodificar. `text` é null quando os bytes não são texto UTF-8. */
export type Base64Outcome = { text: string | null; blob?: Blob };

serve(async (job: Base64Job): Promise<Base64Outcome> => {
  if (job.kind === 'encode') {
    const bytes = typeof job.source === 'string' ? textToBytes(job.source) : new Uint8Array(await job.source.arrayBuffer());
    if (!bytes) throw new UserError('O texto tem um caractere Unicode incompleto e não pode ser convertido para UTF-8.');
    return { text: bytesToBase64(bytes, job.urlSafe) };
  }
  const decoded = base64ToBytes(job.source);
  if (!decoded.ok) {
    const at = decoded.offset === undefined ? null : locate(job.source, decoded.offset);
    throw new UserError(`${at ? `Linha ${at.line}, coluna ${at.column}. ` : ''}${decoded.message}.`);
  }
  // octet-stream: o navegador só salva, sem abrir nem interpretar o conteúdo.
  return { text: bytesToText(decoded.bytes), blob: new Blob([decoded.bytes], { type: 'application/octet-stream' }) };
});
