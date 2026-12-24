import { useRef, useState } from 'react';
import { DownloadButton, ErrorMessage, Progress } from '../../components/feedback';
import { FileDrop } from '../../components/FileDrop';
import { ZipButton } from '../../components/ZipButton';
import { formatSize, withoutExtension } from '../../lib/files';
import { useShortcuts } from '../../lib/useShortcuts';
import { runJob } from '../../lib/worker';
import { MAX_PAGES, MAX_TOTAL_BYTES, moveItems, parseRanges } from './pages';
import type { PageRef, PdfInfo } from './pdf';
import type { PdfJob } from './pdf.worker';
import { closeDocuments, Thumbnail } from './Thumbnail';

interface Page {
  id: number;
  file: File;
  index: number;
  rotation: number;
}
type Output = 'single' | 'each' | 'ranges';

const createWorker = () => new Worker(new URL('./pdf.worker.ts', import.meta.url), { type: 'module' });
const run = <Out,>(job: PdfJob, options: Parameters<typeof runJob<Out, number>>[2]) => runJob<Out, number>(createWorker, job, options);
let nextId = 0;

export default function PdfTool() {
  const [files, setFiles] = useState<{ file: File; signed: boolean }[]>([]);
  const [pages, setPages] = useState<Page[]>([]);
  const [past, setPast] = useState<Page[][]>([]);
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set());
  const [position, setPosition] = useState('1');
  const [output, setOutput] = useState<Output>('single');
  const [ranges, setRanges] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [job, setJob] = useState<{ label: string; done: number; total: number; controller: AbortController } | null>(null);
  const [results, setResults] = useState<{ name: string; blob: Blob }[]>([]);
  const dragged = useRef<number | null>(null);
  const busy = job !== null;

  async function add(chosen: File[]) {
    const controller = new AbortController();
    const problems: string[] = [];
    let bytes = files.reduce((sum, { file }) => sum + file.size, 0);
    let count = pages.length;
    const addedFiles: typeof files = [];
    const addedPages: Page[] = [];
    setErrors([]);
    for (const [i, file] of chosen.entries()) {
      setJob({ label: `Abrindo ${file.name}`, done: i, total: chosen.length, controller });
      if (bytes + file.size > MAX_TOTAL_BYTES) {
        problems.push(`${file.name}: a soma dos arquivos passaria de ${formatSize(MAX_TOTAL_BYTES)}, que é o limite.`);
        continue;
      }
      try {
        const info = await run<PdfInfo>({ kind: 'inspect', file }, { signal: controller.signal });
        if (count + info.pages > MAX_PAGES) {
          problems.push(`${file.name}: a soma passaria de ${MAX_PAGES.toLocaleString('pt-BR')} páginas, que é o limite.`);
          continue;
        }
        bytes += file.size;
        count += info.pages;
        addedFiles.push({ file, signed: info.signed });
        for (let index = 0; index < info.pages; index++) addedPages.push({ id: nextId++, file, index, rotation: 0 });
      } catch (error) {
        if (controller.signal.aborted) break;
        problems.push(`${file.name}: ${(error as Error).message}`);
      }
    }
    setJob(null);
    if (controller.signal.aborted) return;
    setErrors(problems);
    if (!addedPages.length) return;
    setFiles((current) => [...current, ...addedFiles]);
    update([...pages, ...addedPages]);
  }

  function update(next: Page[]) {
    setPast((current) => [...current.slice(-49), pages]);
    setPages(next);
    setResults([]);
  }
  function undo() {
    setPages(past.at(-1)!);
    setPast(past.slice(0, -1));
    setResults([]);
    setSelected(new Set());
  }
  function clear() {
    job?.controller.abort();
    closeDocuments();
    setFiles([]);
    setPages([]);
    setPast([]);
    setSelected(new Set());
    setErrors([]);
    setResults([]);
  }
  function toggle(id: number) {
    const next = new Set(selected);
    if (!next.delete(id)) next.add(id);
    setSelected(next);
  }
  const rotate = () => update(pages.map((page) => (selected.has(page.id) ? { ...page, rotation: (page.rotation + 90) % 360 } : page)));
  function remove() {
    update(pages.filter((page) => !selected.has(page.id)));
    setSelected(new Set());
  }
  useShortcuts({ KeyX: clear });

  async function build() {
    setErrors([]);
    setResults([]);
    let groups: Page[][];
    try {
      groups =
        output === 'single' ? [pages]
        : output === 'each' ? pages.map((page) => [page])
        : parseRanges(ranges, pages.length).map((range) => range.map((i) => pages[i]!));
    } catch (error) {
      setErrors([(error as Error).message]);
      return;
    }
    const used = [...new Set(groups.flat().map((page) => page.file))];
    const outputs: PageRef[][] = groups.map((group) =>
      group.map(({ file, index, rotation }) => ({ source: used.indexOf(file), index, rotation })));
    const controller = new AbortController();
    const progress = { label: 'Gerando PDF', done: 0, total: outputs.length, controller };
    setJob(progress);
    try {
      const blobs = await run<Blob[]>({ kind: 'build', files: used, outputs }, {
        signal: controller.signal,
        onProgress: (done) => setJob({ ...progress, done }),
      });
      const stem = used.length === 1 ? withoutExtension(used[0]!.name) : 'documento';
      const digits = String(blobs.length).length;
      setResults(blobs.map((blob, i) => ({
        blob,
        name: output === 'single' ? `${stem}-novo.pdf` : `${stem}-${String(i + 1).padStart(digits, '0')}.pdf`,
      })));
    } catch (error) {
      if (!controller.signal.aborted) setErrors([(error as Error).message]);
    }
    setJob(null);
  }

  const signed = files.filter((item) => item.signed && pages.some((page) => page.file === item.file));

  return (
    <div className="tool">
      <h2>Juntar, dividir e organizar PDF</h2>
      <FileDrop
        label="Escolher PDFs"
        hint={`Um ou mais arquivos, até ${formatSize(MAX_TOTAL_BYTES)} e ${MAX_PAGES.toLocaleString('pt-BR')} páginas no total.`}
        accept="application/pdf,.pdf"
        multiple
        disabled={busy}
        onFiles={(chosen) => void add(chosen)}
      />
      <ErrorMessage messages={errors} />
      {job && <Progress label={job.label} done={job.done} total={job.total} onCancel={() => job.controller.abort()} />}

      {files.length > 0 && (
        <>
          <div className="message warning">
            {signed.map(({ file }, i) => (
              <p key={i}><strong>{file.name} tem assinatura digital.</strong> O PDF novo não terá uma assinatura válida. Guarde o original.</p>
            ))}
            <p>
              O resultado é um arquivo novo, sem os metadados, marcadores e anexos do original. Formulários deixam de ser editáveis, e links entre páginas param de funcionar.
            </p>
          </div>

          <div className="toolbar sticky">
            <button type="button" onClick={() => setSelected(selected.size === pages.length ? new Set() : new Set(pages.map((page) => page.id)))} disabled={busy || !pages.length}>
              {selected.size > 0 && selected.size === pages.length ? 'Desmarcar todas' : 'Marcar todas'}
            </button>
            <button type="button" onClick={rotate} disabled={busy || !selected.size}>Girar</button>
            <button type="button" onClick={remove} disabled={busy || !selected.size}>Excluir</button>
            <form
              className="inline"
              onSubmit={(event) => {
                event.preventDefault();
                if (Number(position) >= 1) update(moveItems(pages, selected, Math.floor(Number(position))));
              }}
            >
              <button disabled={busy || !selected.size}>Mover para</button>
              <input type="number" inputMode="numeric" min={1} max={pages.length} value={position} aria-label="Nova posição" onChange={(e) => setPosition(e.target.value)} />
            </form>
            <button type="button" onClick={undo} disabled={busy || !past.length}>Desfazer</button>
            <button type="button" onClick={clear}>Limpar</button>
            <span role="status" className="note">
              {pages.length} {pages.length === 1 ? 'página' : 'páginas'}{selected.size > 0 && `, ${selected.size} ${selected.size === 1 ? 'marcada' : 'marcadas'}`}
            </span>
          </div>

          <ol className="pages">
            {pages.map((page, i) => (
              <li
                key={page.id}
                data-selected={selected.has(page.id) || undefined}
                draggable={!busy}
                onDragStart={(event) => {
                  dragged.current = page.id;
                  event.dataTransfer.effectAllowed = 'move';
                }}
                onDragEnd={() => (dragged.current = null)}
                onDragOver={(event) => {
                  if (dragged.current !== null) event.preventDefault();
                }}
                onDrop={(event) => {
                  if (dragged.current === null) return;
                  event.preventDefault();
                  update(moveItems(pages, new Set([dragged.current]), i + 1));
                }}
              >
                <label>
                  <Thumbnail file={page.file} index={page.index} rotation={page.rotation} />
                  <span className="inline">
                    <input type="checkbox" checked={selected.has(page.id)} disabled={busy} onChange={() => toggle(page.id)} />
                    <strong>Página {i + 1}</strong>
                  </span>
                </label>
                <span className="note origin" title={page.file.name}>{page.index + 1} de {page.file.name}</span>
                <span className="move">
                  <button type="button" disabled={busy || i === 0} onClick={() => update(moveItems(pages, new Set([page.id]), i))} aria-label={`Mover página ${i + 1} para antes`}>←</button>
                  <button type="button" disabled={busy || i === pages.length - 1} onClick={() => update(moveItems(pages, new Set([page.id]), i + 2))} aria-label={`Mover página ${i + 1} para depois`}>→</button>
                </span>
              </li>
            ))}
          </ol>

          <fieldset className="options" disabled={busy || !pages.length}>
            <legend><strong>Resultado</strong></legend>
            <label>
              Como gerar
              <select
                value={output}
                onChange={(e) => {
                  setOutput(e.target.value as Output);
                  setResults([]);
                }}
              >
                <option value="single">Um PDF com todas as páginas</option>
                <option value="each">Dividir: um PDF por página</option>
                <option value="ranges">Dividir por intervalos</option>
              </select>
            </label>
            {output === 'ranges' && (
              <label>
                Intervalos, um PDF para cada
                <input
                  type="text"
                  value={ranges}
                  placeholder="1-3, 4-6, 7"
                  onChange={(e) => {
                    setRanges(e.target.value);
                    setResults([]);
                  }}
                />
              </label>
            )}
          </fieldset>
          <div className="toolbar">
            <button type="button" className="primary" onClick={() => void build()} disabled={busy || !pages.length}>Gerar PDF</button>
            {results.length === 1 && <DownloadButton {...results[0]!}>Baixar {results[0]!.name} ({formatSize(results[0]!.blob.size)})</DownloadButton>}
            {results.length > 1 && <ZipButton files={results} name="paginas.zip" />}
            <span role="status">{results.length > 0 && (results.length === 1 ? 'PDF pronto.' : `${results.length} PDFs prontos.`)}</span>
          </div>
        </>
      )}
    </div>
  );
}
