import { readFileSync } from 'node:fs';
import { decodePDFRawStream, PDFDocument, PDFName, PDFRawStream, PDFString } from 'pdf-lib';
import { describe, expect, it } from 'vitest';
import { moveItems, parseRanges } from './pages';
import { buildPdfs, inspectPdf } from './pdf';

const latin1 = (bytes: Uint8Array) => new TextDecoder('latin1').decode(bytes);
const hex = (text: string) => Buffer.from(text).toString('hex').toUpperCase();

/** Todo o conteúdo do arquivo, com os streams descomprimidos, para procurar sobras escondidas. */
async function contents(bytes: Uint8Array) {
  const { context } = await PDFDocument.load(bytes);
  return context.enumerateIndirectObjects()
    .map(([, object]) => (object instanceof PDFRawStream ? latin1(decodePDFRawStream(object).decode()) : object.toString()))
    .join('\n');
}
async function sample(...texts: string[]) {
  const document = await PDFDocument.create();
  texts.forEach((text, i) => document.addPage([100 + i, 200]).drawText(text));
  return document;
}
const widths = async (bytes: Uint8Array) => (await PDFDocument.load(bytes)).getPages().map((page) => page.getWidth());
const ref = (source: number, index: number, rotation = 0) => ({ source, index, rotation });

describe('buildPdfs', () => {
  it('junta arquivos na ordem pedida e soma o giro ao que a página já tinha', async () => {
    const a = await sample('A1', 'A2');
    a.getPage(1).setRotation({ type: 'degrees', angle: 270 } as never);
    const b = await sample('B1');
    const [result] = await buildPdfs([await a.save(), await b.save()], [[ref(1, 0), ref(0, 1, 180), ref(0, 0)]]);
    const document = await PDFDocument.load(result!);
    expect(document.getPages().map((page) => [page.getWidth(), page.getRotation().angle])).toEqual([[100, 0], [101, 90], [100, 0]]);
    const text = await contents(result!);
    for (const expected of ['A1', 'A2', 'B1']) expect(text).toContain(hex(expected));
  });

  it('divide em vários arquivos', async () => {
    const a = await (await sample('1', '2', '3')).save();
    const done: number[] = [];
    const results = await buildPdfs([a], [[ref(0, 0), ref(0, 1)], [ref(0, 2)]], (n) => done.push(n));
    expect(await Promise.all(results.map(widths))).toEqual([[100, 101], [102]]);
    expect(done).toEqual([1, 2]);
  });

  it('não leva a página excluída, mesmo com link apontando para ela', async () => {
    const document = await sample('visivel', 'segredo');
    const [first, second] = document.getPages();
    const link = document.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [0, 0, 9, 9], P: first!.ref, Dest: [second!.ref, 'Fit'] });
    first!.node.addAnnot(document.context.register(link));
    const [result] = await buildPdfs([await document.save()], [[ref(0, 0)]]);
    const text = await contents(result!);
    expect(text).toContain(hex('visivel'));
    expect(text).not.toContain(hex('segredo'));
    expect(text.match(/\/Type \/Page\b/g)).toHaveLength(1);
  });

  it('mantém o que foi preenchido em formulários, sem levar campos de páginas excluídas', async () => {
    const document = await sample('p1', 'p2');
    const form = document.getForm();
    for (const [i, value] of ['nome publico', 'valor sigiloso'].entries()) {
      const field = form.createTextField(`pai.campo${i}`);
      field.setText(value);
      field.addToPage(document.getPage(i));
    }
    const [result] = await buildPdfs([await document.save()], [[ref(0, 0)]]);
    const text = await contents(result!);
    expect(text).toContain(hex('nome publico'));
    expect(text).not.toContain(hex('valor sigiloso'));
    expect(text).not.toContain('valor sigiloso');
  });

  it('não copia metadados', async () => {
    const document = await sample('x');
    document.setAuthor('Fulana');
    const [result] = await buildPdfs([await document.save()], [[ref(0, 0)]]);
    const output = await PDFDocument.load(result!, { updateMetadata: false });
    expect([output.getAuthor(), output.getProducer(), output.getCreationDate()]).toEqual([undefined, undefined, undefined]);
  });
});

describe('inspectPdf', () => {
  it('conta páginas e reconhece assinatura', async () => {
    const document = await sample('x', 'y');
    expect(await inspectPdf(await document.save())).toEqual({ pages: 2, signed: false });
    const signature = document.context.obj({ Type: 'Sig', ByteRange: [0, 1, 2, 3], Contents: PDFString.of('') });
    const field = document.context.obj({ FT: 'Sig', T: PDFString.of('ass'), V: document.context.register(signature) });
    document.catalog.set(PDFName.of('AcroForm'), document.context.obj({ Fields: [document.context.register(field)], SigFlags: 3 }));
    const signed = await document.save({ useObjectStreams: false });
    expect(await inspectPdf(signed)).toEqual({ pages: 2, signed: true });
    expect(await widths((await buildPdfs([signed], [[ref(0, 1)]]))[0]!)).toEqual([101]);
  });

  it.each(['protegido.pdf', 'sem-edicao.pdf'])('explica arquivo com proteção: %s', async (name) => {
    await expect(inspectPdf(readFileSync(`e2e/fixtures/${name}`))).rejects.toThrow('protegido por senha ou contra edição');
  });
  it('explica arquivo inválido', async () => {
    await expect(inspectPdf(new TextEncoder().encode('oi'))).rejects.toThrow('Não é um arquivo PDF');
    await expect(inspectPdf(new Uint8Array())).rejects.toThrow('Não é um arquivo PDF');
    await expect(inspectPdf(new TextEncoder().encode('%PDF-1.7\nlixo'))).rejects.toThrow('danificado');
  });
});

it('parseRanges', () => {
  expect(parseRanges('1-3, 5; 6-', 7)).toEqual([[0, 1, 2], [4], [5, 6]]);
  for (const [text, message] of [['', 'Informe'], ['a', 'não é um intervalo'], ['0', 'fora'], ['2-9', 'fora'], ['3-1', 'invertido'], ['9-', 'fora']]) {
    expect(() => parseRanges(text!, 7), text).toThrow(message);
  }
});

it('moveItems', () => {
  const items = [1, 2, 3, 4, 5].map((id) => ({ id }));
  const move = (ids: number[], position: number) => moveItems(items, new Set(ids), position).map((item) => item.id).join('');
  expect([move([4], 1), move([1], 3), move([2, 5], 1), move([1, 2], 99), move([3], 3)]).toEqual(['41235', '23145', '25134', '34512', '12345']);
});
