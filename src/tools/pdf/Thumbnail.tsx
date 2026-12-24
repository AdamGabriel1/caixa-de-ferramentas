import { getDocument, GlobalWorkerOptions, type PDFDocumentLoadingTask } from 'pdfjs-dist/legacy/build/pdf.min.mjs';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import { useEffect, useRef, useState } from 'react';

// Versão "legacy": mesmo código, com suporte a navegadores um pouco mais antigos.
GlobalWorkerOptions.workerSrc = workerUrl;
const ASSETS = `${import.meta.env.BASE_URL}pdfjs/`;
const WIDTH = 150;
const HEIGHT = 190;

const open = new Map<File, PDFDocumentLoadingTask>();

async function openDocument(file: File) {
  let task = open.get(file);
  if (!task) {
    const data = new Uint8Array(await file.arrayBuffer());
    // Outra miniatura pode ter aberto o arquivo durante a leitura.
    task = open.get(file) ?? getDocument({
      data,
      cMapUrl: `${ASSETS}cmaps/`,
      cMapPacked: true,
      standardFontDataUrl: `${ASSETS}standard_fonts/`,
      wasmUrl: `${ASSETS}wasm/`,
      // O worker busca esses arquivos do próprio site. A página não pode: a CSP dela bloqueia conexões.
      useWorkerFetch: true,
    });
    open.set(file, task);
  }
  return task.promise;
}

export function closeDocuments() {
  for (const task of open.values()) void task.destroy();
  open.clear();
}

export function Thumbnail({ file, index, rotation }: { file: File; index: number; rotation: number }) {
  const box = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(false);
  const [failed, setFailed] = useState(false);

  // Só desenha o que está perto da tela: centenas de páginas não cabem na memória de um celular.
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setVisible(entry!.isIntersecting), { rootMargin: '400px' });
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!visible) return;
    const container = box.current!;
    let canceled = false;
    let cancelRender = () => {};
    void (async () => {
      try {
        const page = await (await openDocument(file)).getPage(index + 1);
        if (canceled) return;
        const turn = (page.rotate + rotation) % 360;
        const size = page.getViewport({ scale: 1, rotation: turn });
        const scale = Math.min(WIDTH / size.width, HEIGHT / size.height) * Math.min(2, devicePixelRatio);
        const viewport = page.getViewport({ scale, rotation: turn });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(viewport.width));
        canvas.height = Math.max(1, Math.round(viewport.height));
        const task = page.render({ canvas, viewport });
        cancelRender = () => task.cancel();
        await task.promise;
        if (canceled) return;
        container.replaceChildren(canvas);
        setFailed(false);
      } catch {
        if (!canceled) setFailed(true);
      }
    })();
    return () => {
      canceled = true;
      cancelRender();
      container.replaceChildren();
    };
  }, [visible, file, index, rotation]);

  return (
    <span className="thumbnail">
      <span ref={box} aria-hidden="true" />
      {failed && <span className="note">Sem prévia</span>}
    </span>
  );
}
