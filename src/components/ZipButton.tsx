import { useState } from 'react';
import { saveBlob } from '../lib/files';
import { runJob } from '../lib/worker';
import type { ZipInput } from '../lib/zip.worker';

const createWorker = () => new Worker(new URL('../lib/zip.worker.ts', import.meta.url), { type: 'module' });

export function ZipButton({ files, name }: { files: ZipInput; name: string }) {
  const [state, setState] = useState<{ busy: boolean; error?: string }>({ busy: false });

  async function download() {
    setState({ busy: true });
    try {
      saveBlob(await runJob<Blob>(createWorker, files), name);
      setState({ busy: false });
    } catch (error) {
      setState({ busy: false, error: (error as Error).message });
    }
  }

  return (
    <>
      <button type="button" className="primary" onClick={download} disabled={state.busy}>
        {state.busy ? 'Montando ZIP…' : 'Baixar tudo em ZIP'}
      </button>
      {state.error && <span role="alert">{state.error}</span>}
    </>
  );
}
