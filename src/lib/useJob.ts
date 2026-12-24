import { useEffect, useState } from 'react';
import { runJob } from './worker';

type Outcome<In, Out> = { input: In; output?: Out; error?: string };

/**
 * Processa `input` em um worker sempre que ele muda, com uma pausa curta para esperar a digitação.
 * `input` deve vir de useMemo. Até o novo resultado chegar, `done` guarda o anterior e `pending` é true.
 */
export function useJob<In, Out>(createWorker: () => Worker, input: In | null, timeLimit?: { ms: number; message: string }) {
  const [done, setDone] = useState<Outcome<In, Out> | null>(null);

  useEffect(() => {
    if (input === null) {
      setDone(null);
      return;
    }
    const controller = new AbortController();
    const { signal } = controller;
    const delay = setTimeout(() => {
      runJob<Out>(createWorker, input, { signal, timeLimit }).then(
        (output) => setDone({ input, output }),
        (error: Error) => {
          if (!signal.aborted) setDone({ input, error: error.message });
        },
      );
    }, 150);
    return () => {
      clearTimeout(delay);
      controller.abort();
    };
  }, [createWorker, input, timeLimit]);

  return { done: input === null ? null : done, pending: input !== null && done?.input !== input };
}
