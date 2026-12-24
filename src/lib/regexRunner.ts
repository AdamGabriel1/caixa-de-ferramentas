import type { RegexJob, RegexResult } from './regex';

export const TIME_LIMIT_MS = 1000;
const LOAD_LIMIT_MS = 10_000;

/** Executa a regex em um Web Worker próprio, encerrado ao terminar, ao passar do tempo ou ao cancelar. */
export function runInWorker(job: RegexJob, onResult: (result: RegexResult) => void): () => void {
  const worker = new Worker(new URL('./regex.worker.ts', import.meta.url), { type: 'module' });
  let timer = setTimeout(
    () => finish({ ok: false, message: 'O executor de regex não carregou. Recarregue a página.' }),
    LOAD_LIMIT_MS,
  );

  function cancel() {
    clearTimeout(timer);
    worker.terminate();
  }
  function finish(result: RegexResult) {
    cancel();
    onResult(result);
  }

  worker.onerror = () => finish({ ok: false, message: 'Não foi possível executar a regex. Recarregue a página.' });
  worker.onmessage = ({ data }: MessageEvent<'started' | RegexResult>) => {
    if (data !== 'started') return finish(data);
    clearTimeout(timer);
    timer = setTimeout(
      () => finish({
        ok: false,
        message: `Interrompida após ${TIME_LIMIT_MS / 1000} segundo. Repetições aninhadas, como (a+)+, costumam causar isso.`,
      }),
      TIME_LIMIT_MS,
    );
  };
  worker.postMessage(job);
  return cancel;
}
