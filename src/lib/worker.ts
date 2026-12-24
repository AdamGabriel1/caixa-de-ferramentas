export type WorkerMessage<Out, Progress> =
  | { type: 'started' }
  | { type: 'progress'; value: Progress }
  | { type: 'done'; value: Out }
  | { type: 'error'; message: string };

const LOAD_LIMIT_MS = 30_000;

interface Options<Progress> {
  onProgress?: (value: Progress) => void;
  signal?: AbortSignal;
  /** Conta a partir do início do trabalho, sem o tempo de carregar o worker. */
  timeLimit?: { ms: number; message: string };
}

/**
 * Executa um trabalho em um worker próprio, encerrado ao terminar, falhar, cancelar ou passar do tempo.
 * Rejeita com uma mensagem pronta para a tela, ou com AbortError se foi cancelado.
 */
export function runJob<Out, Progress = never>(
  createWorker: () => Worker,
  input: unknown,
  { onProgress, signal, timeLimit }: Options<Progress> = {},
): Promise<Out> {
  return new Promise((resolve, reject) => {
    signal?.throwIfAborted();
    const worker = createWorker();
    const fail = (message: string) => finish(() => reject(new Error(message)));
    let timer = setTimeout(() => fail('A ferramenta não carregou. Recarregue a página.'), LOAD_LIMIT_MS);
    const abort = () => finish(() => reject(signal!.reason));

    function finish(settle: () => void) {
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
      worker.terminate();
      settle();
    }

    signal?.addEventListener('abort', abort);
    worker.onerror = () => fail('O processamento falhou. O arquivo pode ser grande demais para a memória deste aparelho.');
    worker.onmessage = ({ data }: MessageEvent<WorkerMessage<Out, Progress>>) => {
      if (data.type === 'started') {
        clearTimeout(timer);
        if (timeLimit) timer = setTimeout(() => fail(timeLimit.message), timeLimit.ms);
      } else if (data.type === 'progress') onProgress?.(data.value);
      else if (data.type === 'done') finish(() => resolve(data.value));
      else fail(data.message);
    };
    worker.postMessage(input);
  });
}
