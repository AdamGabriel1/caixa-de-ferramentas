import { errorMessage, serve, UserError } from '../../lib/workerHost';
import { fit, FORMAT_NAMES, type Converted, type JobInput, type JobProgress, type Options } from './options';
import type { ImageType } from './header';

serve<JobInput, null, JobProgress>(async ({ files, options }, report) => {
  // Uma por vez: decodificar várias juntas estoura a memória de celulares.
  for (const { id, file, type } of files) {
    try {
      report({ id, result: await convert(file, options.format === 'original' ? type : options.format, options) });
    } catch (error) {
      report({ id, result: { error: errorMessage(error) } });
    }
  }
  return null;
});

async function convert(file: File, type: ImageType, options: Options): Promise<Converted> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new UserError('O navegador não conseguiu abrir a imagem. O arquivo pode estar danificado.');
  }
  try {
    const { width, height } = fit(bitmap.width, bitmap.height, options.maxWidth, options.maxHeight);
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext('2d');
    if (!context) throw tooLarge();
    // Alguns navegadores não acusam erro em telas grandes demais: apenas não desenham nada.
    context.fillStyle = '#fff';
    context.fillRect(0, 0, 1, 1);
    if (context.getImageData(0, 0, 1, 1).data[3] === 0) throw tooLarge();
    context.clearRect(0, 0, 1, 1);

    if (type === 'image/jpeg') context.fillRect(0, 0, width, height); // JPEG não tem transparência
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, 0, 0, width, height);
    const blob = await canvas.convertToBlob({ type, quality: options.quality / 100 });
    // Sem suporte ao formato, o navegador devolve PNG em silêncio.
    if (blob.type !== type) throw new UserError(`Este navegador não grava ${FORMAT_NAMES[type]}. Escolha outro formato.`);
    return { blob, width, height };
  } finally {
    bitmap.close();
  }
}

const tooLarge = () => new UserError('A imagem final é grande demais para este navegador. Defina uma largura ou altura menor.');
