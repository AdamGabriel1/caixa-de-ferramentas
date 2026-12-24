import { useDeferredValue, useMemo, useRef, useState } from 'react';
import { base64ToBytes, bytesToBase64, bytesToText, textToBytes } from './base64';
import { locate } from '../json/json';
import { Output } from '../../components/Output';
import { useShortcuts } from '../../lib/useShortcuts';

const FILE_LIMIT_MB = 10;

function size(bytes: number) {
  if (bytes < 1024) return `${bytes} ${bytes === 1 ? 'byte' : 'bytes'}`;
  const [value, unit] = bytes < 1024 ** 2 ? [bytes / 1024, 'KB'] : [bytes / 1024 ** 2, 'MB'];
  return `${value.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} ${unit}`;
}

function download(bytes: Uint8Array<ArrayBuffer>, name: string) {
  // octet-stream: o navegador só salva, sem abrir nem interpretar o conteúdo.
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export default function Base64Tool() {
  const [decoding, setDecoding] = useState(false);
  const [text, setText] = useState('');
  const [urlSafe, setUrlSafe] = useState(false);
  const [file, setFile] = useState<{ name: string; bytes: Uint8Array } | null>(null);
  const [fileError, setFileError] = useState('');
  const [fileName, setFileName] = useState('decodificado.bin');
  const input = useRef<HTMLTextAreaElement>(null);
  const lastPick = useRef(0);

  const source = useDeferredValue(text);
  const encoded = useMemo(() => {
    if (decoding) return '';
    const bytes = file ? file.bytes : textToBytes(source);
    return bytes && bytesToBase64(bytes, urlSafe);
  }, [decoding, file, source, urlSafe]);
  const decoded = useMemo(() => (decoding && source.trim() ? base64ToBytes(source) : null), [decoding, source]);
  const decodedText = useMemo(() => (decoded?.ok ? bytesToText(decoded.bytes) : null), [decoded]);
  const position = decoded?.ok === false && decoded.offset !== undefined ? locate(source, decoded.offset) : null;

  function clear() {
    lastPick.current++;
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
  async function pick(picked: File | undefined) {
    if (!picked) return;
    const pickId = ++lastPick.current;
    setFileError('');
    if (picked.size > FILE_LIMIT_MB * 1024 ** 2) {
      setFileError(`O arquivo tem ${size(picked.size)}. O limite é ${FILE_LIMIT_MB} MB.`);
      return;
    }
    try {
      const bytes = new Uint8Array(await picked.arrayBuffer());
      if (pickId === lastPick.current) setFile({ name: picked.name, bytes });
    } catch {
      if (pickId === lastPick.current) setFileError('Não foi possível ler o arquivo.');
    }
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
          <>
            <label className="file">
              Escolher arquivo
              <input
                type="file"
                onChange={(e) => {
                  void pick(e.target.files?.[0]);
                  e.target.value = ''; // permite escolher o mesmo arquivo de novo
                }}
              />
            </label>
            <label className="inline">
              <input type="checkbox" checked={urlSafe} onChange={(e) => setUrlSafe(e.target.checked)} />
              Formato para URL (- e _, sem =)
            </label>
          </>
        )}
      </div>

      <div className="panes">
        <section className="pane">
          <div className="pane-head">
            <label htmlFor="base64-entrada">{decoding ? 'Base64 de entrada' : 'Texto de entrada'}</label>
            <button type="button" onClick={clear} disabled={!text && !file}>Limpar</button>
          </div>
          {file && <p className="message">Codificando o arquivo <strong>{file.name}</strong> ({size(file.bytes.length)}). Limpe para voltar ao texto.</p>}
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
            aria-invalid={decoded?.ok === false}
            aria-describedby="base64-status"
          />
        </section>
        <Output
          label={decoding ? 'Texto decodificado' : 'Base64 gerado'}
          text={(decoding ? decodedText : encoded) ?? ''}
          placeholder="O resultado aparece aqui."
        />
      </div>

      <div id="base64-status" role="status">
        {fileError && <p className="message error">{fileError}</p>}
        {encoded === null && <p className="message error">O texto tem um caractere Unicode incompleto e não pode ser convertido para UTF-8.</p>}
        {decoded?.ok === false && (
          <p className="message error">
            {position && <strong>Linha {position.line}, coluna {position.column}. </strong>}
            {decoded.message}.
          </p>
        )}
        {decoded?.ok && decodedText === null && (
          <p className="message">O conteúdo não é texto UTF-8. Deve ser um arquivo: use o botão abaixo para baixar.</p>
        )}
      </div>
      {decoded?.ok && (
        <div className="toolbar">
          <label className="inline">
            Nome do arquivo
            <input className="name" value={fileName} onChange={(e) => setFileName(e.target.value)} spellCheck={false} />
          </label>
          <button type="button" onClick={() => download(decoded.bytes, fileName.trim() || 'decodificado.bin')}>
            Baixar arquivo ({size(decoded.bytes.length)})
          </button>
          <p className="note">Só abra o arquivo se confiar em quem enviou o Base64.</p>
        </div>
      )}
    </div>
  );
}
