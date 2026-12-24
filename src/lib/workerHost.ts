import type { WorkerMessage } from './worker';

/** Erro com mensagem escrita para a pessoa que usa o app. */
export class UserError extends Error {}

export function errorMessage(error: unknown): string {
  if (error instanceof UserError) return error.message;
  if (error instanceof RangeError) return 'Faltou memória neste aparelho. Tente com menos arquivos ou arquivos menores.';
  return `Falha inesperada. Detalhe: ${error instanceof Error ? error.message : String(error)}`;
}

/** Lado do worker de `runJob`. */
export function serve<In, Out, Progress = never>(
  handler: (input: In, report: (value: Progress) => void) => Out | Promise<Out>,
) {
  const post = (message: WorkerMessage<Out, Progress>) => self.postMessage(message);
  self.onmessage = async ({ data }: MessageEvent<In>) => {
    post({ type: 'started' });
    try {
      post({ type: 'done', value: await handler(data, (value) => post({ type: 'progress', value })) });
    } catch (error) {
      post({ type: 'error', message: errorMessage(error) });
    }
  };
}
