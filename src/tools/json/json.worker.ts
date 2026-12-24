import { locate } from '../../lib/locate';
import { serve } from '../../lib/workerHost';
import { processJson } from './json';

export interface JsonJob {
  text: string;
  indent: string | null;
}

function run({ text, indent }: JsonJob) {
  const result = processJson(text, indent);
  if (!result.ok) return { ...result, ...locate(text, result.offset) };
  return { ...result, lossy: result.lossy.map((number) => ({ ...number, line: locate(text, number.offset).line })) };
}
export type JsonOutcome = ReturnType<typeof run>;

serve(run);
