import { useMemo, useRef, useState } from 'react';
import { DownloadButton, ErrorMessage } from '../../components/feedback';
import { FileDrop } from '../../components/FileDrop';
import { Output } from '../../components/Output';
import { formatSize } from '../../lib/files';
import { useJob } from '../../lib/useJob';
import { useShortcuts } from '../../lib/useShortcuts';
import type { Base64Job, Base64Outcome } from './base64.worker';

const MAX_FILE_BYTES = 10 * 1024 ** 2;
/** Suficiente para um arquivo no limite, que cresce um terço em Base64. */
const MAX_LENGTH = 15_000_000;
const createWorker = () => new Worker(new URL('./base64.worker.ts', import.meta.url), { type: 'module' });

export default function Base64Tool() {
  const [decoding, setDecoding] = useState(false);
  const [text, setText] = useState('');
  const [urlSafe, setUrlSafe] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState('');
  const [fileName, setFileName] = useState('decodificado.bin');
  const input = useRef<HTMLTextAreaElement>(null);

  const tooLong = text.length > MAX_LENGTH;
  const job = useMemo((): Base64Job | null => {
    if (file) return { kind: 'encode', source: file, urlSafe };
    if (tooLong || !(decoding ? text.trim() : text)) return null;
    return decoding ? { kind: 'decode', source: text } : { kind: 'encode', source: text, urlSafe };
  }, [decoding, file, text, tooLong, urlSafe]);
  const { done, pending } = useJob<Base64Job, Base64Outcome>(createWorker, job);
  // Ao trocar de operação, o resultado anterior é da outra.
  const output = done?.input.kind === (decoding ? 'decode' : 'encode') ? done.output : undefined;
  const error = tooLong ? `O texto passa do limite de ${MAX_LENGTH.toLocaleString('pt-BR')} caracteres.` : done?.error;

  function clear() {
    setText('');
    setFile(null);
    setFileError('');
    input.current?.focus();
  }
  function changeDirection(next: boolean) {
    if (next === decoding) return;
    clear();
    setDecoding(next);
  }
  function pick(picked: File) {
    const tooBig = picked.size > MAX_FILE_BYTES;
    setFileError(tooBig ? `${picked.name}: tem ${formatSize(picked.size)}. O limite é ${formatSize(MAX_FILE_BYTES)}.` : '');
    if (!tooBig) setFile(picked);
  }
  useShortcuts({ KeyS: () => changeDirection(!decoding), KeyX: clear });

  return (
    <div className="tool">
      <h2>Codificar e decodificar Base64</h2>
      <p className="message warning">
        <strong>Base64 não é criptografia.</strong> Qualquer pessoa decodifica sem senha. Não use para proteger senhas, tokens ou dados pessoais.
      </p>
      <div className="toolbar">
        <fieldset className="choice">
          <legend className="sr-only">Operação</legend>
          <label><input type="radio" name="base64-operacao" checked={!decoding} onChange={() => changeDirection(false)} />Codificar</label>
          <label><input type="radio" name="base64-operacao" checked={decoding} onChange={() => changeDirection(true)} />Decodificar</label>
        </fieldset>
        {!decoding && (
          <label className="inline">
            <input type="checkbox" checked={urlSafe} onChange={(e) => setUrlSafe(e.target.checked)} />
            Formato para URL (- e _, sem =)
          </label>
        )}
      </div>
      {!decoding && (
        <FileDrop
          label="Escolher arquivo"
          hint={`Ou digite um texto abaixo. Qualquer tipo de arquivo, até ${formatSize(MAX_FILE_BYTES)}.`}
          accept=""
          onFiles={([picked]) => pick(picked!)}
        />
      )}
      <ErrorMessage messages={fileError ? [fileError] : []} />

      <div className="panes">
        <section className="pane">
          <div className="pane-head">
            <label htmlFor="base64-entrada">{decoding ? 'Base64 de entrada' : 'Texto de entrada'}</label>
            <button type="button" onClick={clear} disabled={!text && !file}>Limpar</button>
          </div>
          {file && <p className="message">Codificando o arquivo <strong>{file.name}</strong> ({formatSize(file.size)}). Limpe para voltar ao texto.</p>}
          <textarea
            id="base64-entrada"
            ref={input}
            className="code"
            hidden={file !== null}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={decoding ? 'T2zDoSwgbXVuZG8h' : 'Olá, mundo!'}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            aria-invalid={Boolean(error)}
            aria-describedby="base64-status"
          />
        </section>
        <Output
          label={decoding ? 'Texto decodificado' : 'Base64 gerado'}
          text={output?.text ?? ''}
          pending={pending}
          placeholder="O resultado aparece aqui."
        />
      </div>

      <div id="base64-status" role="status">
        {error && <p className="message error">{error}</p>}
        {output?.text === null && <p className="message">O conteúdo não é texto UTF-8. Deve ser um arquivo: use o botão abaixo para baixar.</p>}
      </div>
      {output?.blob && !pending && (
        <div className="toolbar">
          <label className="inline">
            Nome do arquivo
            <input className="name" value={fileName} onChange={(e) => setFileName(e.target.value)} spellCheck={false} />
          </label>
          <DownloadButton blob={output.blob} name={fileName.trim() || 'decodificado.bin'}>
            Baixar arquivo ({formatSize(output.blob.size)})
          </DownloadButton>
          <p className="note">Só abra o arquivo se confiar em quem enviou o Base64.</p>
        </div>
      )}
    </div>
  );
}
