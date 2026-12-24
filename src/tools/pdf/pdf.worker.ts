import { serve } from '../../lib/workerHost';
import { buildPdfs, inspectPdf, type PageRef, type PdfInfo } from './pdf';

export type PdfJob = { kind: 'inspect'; file: File } | { kind: 'build'; files: File[]; outputs: PageRef[][] };

const read = async (file: File) => new Uint8Array(await file.arrayBuffer());

serve<PdfJob, PdfInfo | Blob[], number>(async (job, report) => {
  if (job.kind === 'inspect') return inspectPdf(await read(job.file));
  const sources: Uint8Array[] = [];
  for (const file of job.files) sources.push(await read(file));
  const outputs = await buildPdfs(sources, job.outputs, report);
  return outputs.map((bytes) => new Blob([bytes], { type: 'application/pdf' }));
});
