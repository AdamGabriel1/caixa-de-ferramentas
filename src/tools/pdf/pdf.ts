import { degrees, EncryptedPDFError, PDFArray, PDFDict, PDFDocument, PDFName } from 'pdf-lib';
import { UserError } from '../../lib/workerHost';

export interface PdfInfo {
  pages: number;
  signed: boolean;
}
export interface PageRef {
  /** Posição do arquivo na lista enviada. */
  source: number;
  /** Página no arquivo original, a partir de 0. */
  index: number;
  /** Giro adicional em graus, no sentido horário. */
  rotation: number;
}

/** Procura texto ASCII nos bytes, sem converter o arquivo inteiro em string. */
function includesAscii(bytes: Uint8Array, text: string, limit = bytes.length): boolean {
  const codes = [...text].map((char) => char.charCodeAt(0));
  for (let at = bytes.indexOf(codes[0]!); at >= 0 && at < limit; at = bytes.indexOf(codes[0]!, at + 1)) {
    if (codes.every((code, i) => bytes[at + i] === code)) return true;
  }
  return false;
}

async function load(bytes: Uint8Array): Promise<PDFDocument> {
  if (!includesAscii(bytes, '%PDF-', 1024)) throw new UserError('Não é um arquivo PDF.');
  try {
    const document = await PDFDocument.load(bytes, { updateMetadata: false });
    if (document.getPageCount() === 0) throw new Error('sem páginas');
    return document;
  } catch (error) {
    if (error instanceof EncryptedPDFError || includesAscii(bytes, '/Encrypt')) {
      throw new UserError('O PDF está protegido por senha ou contra edição. Salve uma cópia sem proteção no programa de origem e tente de novo.');
    }
    throw new UserError('O PDF está danificado ou usa um formato que não foi possível ler.');
  }
}

export async function inspectPdf(bytes: Uint8Array): Promise<PdfInfo> {
  const document = await load(bytes);
  // A assinatura guarda /ByteRange fora de blocos comprimidos, porque ele aponta posições do próprio arquivo.
  return { pages: document.getPageCount(), signed: includesAscii(bytes, '/ByteRange') };
}

/**
 * O pdf-lib copia tudo o que a página referencia. Um link ou campo de formulário que aponte para outra
 * página levaria essa página, mesmo excluída, escondida no arquivo novo. Aqui essas ligações são cortadas.
 */
function isolatePages(document: PDFDocument) {
  const pages = document.getPages();
  if (document.catalog.has(PDFName.of('AcroForm'))) {
    // Achatar mantém visível o que foi preenchido. Alguns formulários e assinaturas não permitem.
    try {
      document.getForm().flatten();
    } catch { /* segue com os campos como estão */ }
  }
  for (const { node } of pages) {
    const annotations = node.lookup(PDFName.of('Annots'));
    if (!(annotations instanceof PDFArray)) continue;
    for (let i = 0; i < annotations.size(); i++) {
      const annotation = annotations.lookup(i);
      if (annotation instanceof PDFDict && annotation.get(PDFName.of('Subtype')) === PDFName.of('Widget')) {
        annotation.delete(PDFName.of('Parent')); // leva aos campos das outras páginas
      }
    }
  }
  for (const page of pages) document.context.delete(page.ref);
}

/** Monta um PDF novo para cada lista de páginas. */
export async function buildPdfs(
  sources: Uint8Array[],
  outputs: PageRef[][],
  onOutput: (done: number) => void = () => {},
): Promise<Uint8Array<ArrayBuffer>[]> {
  const documents = new Map<number, PDFDocument>();
  const results: Uint8Array<ArrayBuffer>[] = [];
  for (const refs of outputs) {
    // Sem updateMetadata, o arquivo não recebe data nem nome de programa.
    const output = await PDFDocument.create({ updateMetadata: false });
    const pages = new Array(refs.length);
    for (const source of new Set(refs.map((ref) => ref.source))) {
      let document = documents.get(source);
      if (!document) {
        document = await load(sources[source]!);
        isolatePages(document);
        documents.set(source, document);
      }
      const positions = refs.flatMap((ref, position) => (ref.source === source ? [position] : []));
      const copies = await output.copyPages(document, positions.map((position) => refs[position]!.index));
      positions.forEach((position, i) => (pages[position] = copies[i]));
    }
    refs.forEach(({ rotation }, i) => {
      const page = output.addPage(pages[i]);
      if (rotation) page.setRotation(degrees((page.getRotation().angle + rotation) % 360));
    });
    results.push((await output.save()) as Uint8Array<ArrayBuffer>);
    onOutput(results.length);
  }
  return results;
}
