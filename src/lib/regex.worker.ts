import { runRegex, type RegexJob } from './regex';

self.onmessage = ({ data }: MessageEvent<RegexJob>) => {
  // Avisa antes de começar, para o limite de tempo não contar o carregamento do worker.
  self.postMessage('started');
  self.postMessage(runRegex(data));
};
