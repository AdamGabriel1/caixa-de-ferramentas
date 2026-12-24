import { useEffect, useRef, useState } from 'react';
import { DownloadButton, ErrorMessage, Progress } from '../../components/feedback';
import { FileDrop } from '../../components/FileDrop';
import { ZipButton } from '../../components/ZipButton';
import { formatSize } from '../../lib/files';
import { useShortcuts } from '../../lib/useShortcuts';
import { runJob } from '../../lib/worker';
import type { ImageInfo } from './header';
import { FORMAT_NAMES, inspectImage, MAX_FILE_BYTES, MAX_FILES, outputNames, type JobProgress, type Options } from './options';

interface Item {
  id: number;
  file: File;
  info: ImageInfo;
}

const createWorker = () => new Worker(new URL('./imagens.worker.ts', import.meta.url), { type: 'module' });
let nextId = 0;

export default function ImageTool() {
  const [items, setItems] = useState<Item[]>([]);
  const [results, setResults] = useState<Record<number, JobProgress['result']>>({});
  const [options, setOptions] = useState<Options>({ format: 'original', quality: 80, maxWidth: null, maxHeight: null });
  const [errors, setErrors] = useState<string[]>([]);
  const [job, setJob] = useState<AbortController | null>(null);
  const [reading, setReading] = useState(false);
  const busy = job !== null || reading;
  const cleared = useRef(0);

  async function add(files: File[]) {
    const round = cleared.current;
    const problems: string[] = [];
    const room = MAX_FILES - items.length;
    if (files.length > room) problems.push(`O limite é ${MAX_FILES} imagens por vez. ${files.length - room} ficaram de fora.`);
    setReading(true);
    const added: Item[] = [];
    for (const file of files.slice(0, room)) {
      try {
        added.push({ id: nextId++, file, info: await inspectImage(file) });
      } catch (error) {
        problems.push((error as Error).message);
      }
    }
    setReading(false);
    if (round !== cleared.current) return;
    setItems((current) => [...current, ...added]);
    setErrors(problems);
  }

  function change(next: Partial<Options>) {
    setOptions({ ...options, ...next });
    setResults({}); // os resultados eram das opções anteriores
  }

  async function convert() {
    const controller = new AbortController();
    setJob(controller);
    setResults({});
    setErrors([]);
    try {
      await runJob<null, JobProgress>(
        createWorker,
        { files: items.map(({ id, file, info }) => ({ id, file, type: info.type })), options },
        { signal: controller.signal, onProgress: ({ id, result }) => setResults((current) => ({ ...current, [id]: result })) },
      );
    } catch (error) {
      if (!controller.signal.aborted) setErrors([(error as Error).message]);
    }
    setJob(null);
  }

  function clear() {
    cleared.current++;
    job?.abort();
    setItems([]);
    setResults({});
    setErrors([]);
  }
  useShortcuts({ KeyX: clear });

  const converted = items.flatMap((item) => {
    const result = results[item.id];
    return result && 'blob' in result ? [{ ...result, id: item.id, name: item.file.name, type: result.blob.type }] : [];
  });
  const names = outputNames(converted);
  const downloads = new Map(converted.map((result, i) => [result.id, { blob: result.blob, name: names[i]! }]));
  const losesTransparency = options.format === 'image/jpeg' && items.some(({ info }) => info.type !== 'image/jpeg');
  const onlyPng = options.format === 'image/png' || (options.format === 'original' && items.length > 0 && items.every(({ info }) => info.type === 'image/png'));

  return (
    <div className="tool">
      <h2>Converter, comprimir e redimensionar imagens</h2>
      <FileDrop
        label="Escolher imagens"
        hint={`JPEG, PNG ou WebP. Até ${MAX_FILES} imagens de ${formatSize(MAX_FILE_BYTES)} cada.`}
        accept="image/jpeg,image/png,image/webp"
        multiple
        disabled={busy}
        onFiles={(files) => void add(files)}
      />
      <ErrorMessage messages={errors} />

      <fieldset className="options" disabled={busy}>
        <legend className="sr-only">Opções</legend>
        <label>
          Formato
          <select value={options.format} onChange={(e) => change({ format: e.target.value as Options['format'] })}>
            <option value="original">Manter o original</option>
            {Object.entries(FORMAT_NAMES).map(([type, name]) => <option key={type} value={type}>{name}</option>)}
          </select>
        </label>
        <label>
          Qualidade: {onlyPng ? 'sem perda' : `${options.quality}%`}
          <input type="range" min={10} max={100} step={5} value={options.quality} disabled={onlyPng} onChange={(e) => change({ quality: Number(e.target.value) })} />
        </label>
        <SizeInput label="Largura máxima (px)" value={options.maxWidth} onChange={(maxWidth) => change({ maxWidth })} />
        <SizeInput label="Altura máxima (px)" value={options.maxHeight} onChange={(maxHeight) => change({ maxHeight })} />
      </fieldset>
      <p className="note">
        A proporção é mantida, e imagens menores não são ampliadas.
        {onlyPng && ' PNG não tem ajuste de qualidade: para diminuir o arquivo, reduza as dimensões ou escolha WebP.'}
      </p>

      <div className="message warning">
        <p><strong>Os metadados são removidos</strong>, como data, câmera, local e perfil de cor. A foto já sai na orientação correta.</p>
        {losesTransparency && <p><strong>JPEG não tem transparência.</strong> As áreas transparentes ficam brancas. Para mantê-las, use PNG ou WebP.</p>}
        {items.some(({ info }) => info.animated) && <p><strong>Há imagem animada.</strong> Só o primeiro quadro é mantido.</p>}
      </div>

      {items.length > 0 && (
        <>
          <div className="toolbar">
            <button type="button" className="primary" onClick={() => void convert()} disabled={busy}>
              {items.length === 1 ? 'Converter imagem' : `Converter ${items.length} imagens`}
            </button>
            {converted.length > 1 && !busy && <ZipButton files={[...downloads.values()]} name="imagens.zip" />}
            <button type="button" onClick={clear}>Limpar</button>
          </div>
          {job && (
            <Progress
              label={`Convertendo ${Math.min(Object.keys(results).length + 1, items.length)} de ${items.length}`}
              done={Object.keys(results).length}
              total={items.length}
              onCancel={() => job.abort()}
            />
          )}
          <ul className="files">
            {items.map(({ id, file, info }) => {
              const result = results[id];
              const download = downloads.get(id);
              return (
                <li key={id}>
                  {result && 'blob' in result ? <Preview blob={result.blob} /> : <span className="preview" />}
                  <div>
                    <strong>{download?.name ?? file.name}</strong>
                    <p className="note">{info.type.slice(6).toUpperCase()}, {info.width} × {info.height}, {formatSize(file.size)}</p>
                    {result && 'blob' in result && (
                      <p>{FORMAT_NAMES[result.blob.type as keyof typeof FORMAT_NAMES]}, {result.width} × {result.height}, {formatSize(result.blob.size)} ({change100(file.size, result.blob.size)})</p>
                    )}
                    {result && 'error' in result && <p className="error-text" role="alert">{result.error}</p>}
                  </div>
                  {download
                    ? <DownloadButton {...download}>Baixar<span className="sr-only"> {download.name}</span></DownloadButton>
                    : (
                      <button type="button" disabled={busy} onClick={() => setItems(items.filter((item) => item.id !== id))}>
                        Remover<span className="sr-only"> {file.name}</span>
                      </button>
                    )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}

function change100(before: number, after: number) {
  const percent = Math.round((after / before - 1) * 100);
  return percent === 0 ? 'mesmo tamanho' : `${Math.abs(percent).toLocaleString('pt-BR')}% ${percent < 0 ? 'menor' : 'maior'}`;
}

function SizeInput({ label, value, onChange }: { label: string; value: number | null; onChange: (value: number | null) => void }) {
  return (
    <label>
      {label}
      <input
        type="number"
        inputMode="numeric"
        min={1}
        placeholder="original"
        value={value ?? ''}
        onChange={(e) => onChange(Math.floor(Number(e.target.value)) >= 1 ? Math.floor(Number(e.target.value)) : null)}
      />
    </label>
  );
}

function Preview({ blob }: { blob: Blob }) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    const next = URL.createObjectURL(blob);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [blob]);
  return <img className="preview" src={url} alt="" loading="lazy" />;
}
