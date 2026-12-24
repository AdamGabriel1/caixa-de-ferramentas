import { useMemo, useRef, useState } from 'react';
import { Output } from '../../components/Output';
import { useJob } from '../../lib/useJob';
import { useShortcuts } from '../../lib/useShortcuts';
import type { JsonJob, JsonOutcome } from './json.worker';

const INDENTS = { '2 espaços': '  ', '4 espaços': '    ', Tab: '\t' };
type Indent = keyof typeof INDENTS;
const MAX_LENGTH = 10_000_000;
const createWorker = () => new Worker(new URL('./json.worker.ts', import.meta.url), { type: 'module' });

export default function JsonTool() {
  const [text, setText] = useState('');
  const [minify, setMinify] = useState(false);
  const [indent, setIndent] = useState<Indent>('2 espaços');
  const input = useRef<HTMLTextAreaElement>(null);

  const tooLong = text.length > MAX_LENGTH;
  const job = useMemo(
    (): JsonJob | null => (tooLong || !text.trim() ? null : { text, indent: minify ? null : INDENTS[indent] }),
    [text, tooLong, minify, indent],
  );
  const { done, pending } = useJob<JsonJob, JsonOutcome>(createWorker, job);
  const result = done?.output;
  const error = result && !result.ok ? result : null;
  const lossy = result?.ok ? result.lossy : [];
  const lossyCount = result?.ok ? result.lossyCount : 0;

  function clear() {
    setText('');
    input.current?.focus();
  }
  function goToError() {
    if (!error || pending || !input.current) return;
    input.current.focus();
    input.current.setSelectionRange(error.offset, error.offset + error.char.length);
  }
  useShortcuts({ KeyF: () => setMinify(false), KeyM: () => setMinify(true), KeyX: clear });

  return (
    <div className="tool">
      <h2>Formatar, minificar e validar JSON</h2>
      <div className="toolbar">
        <fieldset className="choice">
          <legend className="sr-only">Saída</legend>
          <label><input type="radio" name="json-saida" checked={!minify} onChange={() => setMinify(false)} />Formatar</label>
          <label><input type="radio" name="json-saida" checked={minify} onChange={() => setMinify(true)} />Minificar</label>
        </fieldset>
        <label className="inline">
          Recuo
          <select value={indent} disabled={minify} onChange={(e) => setIndent(e.target.value as Indent)}>
            {Object.keys(INDENTS).map((name) => <option key={name}>{name}</option>)}
          </select>
        </label>
      </div>

      <div className="panes">
        <section className="pane">
          <div className="pane-head">
            <label htmlFor="json-entrada">JSON de entrada</label>
            <button type="button" onClick={clear} disabled={!text}>Limpar</button>
          </div>
          <textarea
            id="json-entrada"
            ref={input}
            className="code"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={'{"cole": "seu JSON aqui"}'}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            aria-invalid={error !== null}
            aria-describedby="json-status"
          />
        </section>
        <Output label={minify ? 'JSON minificado' : 'JSON formatado'} text={result?.ok ? result.output : ''} pending={pending} placeholder="O resultado aparece aqui." />
      </div>

      <div id="json-status" role="status">
        {tooLong && <p className="message error">O texto passa do limite de {MAX_LENGTH.toLocaleString('pt-BR')} caracteres.</p>}
        {done?.error && <p className="message error">{done.error}</p>}
        {error && (
          <div className="message error">
            <p><strong>Linha {error.line}, coluna {error.column}.</strong> {error.message}.</p>
            <pre className="code">{error.before}<mark>{error.char || '⏎'}</mark>{error.after}</pre>
            <button type="button" onClick={goToError}>Ir para o erro</button>
          </div>
        )}
        {result?.ok && <p className="message ok">JSON válido.</p>}
      </div>
      {lossy.length > 0 && (
        <div className="message warning">
          <p>
            <strong>{lossyCount === 1 ? 'Um número pode' : `${lossyCount.toLocaleString('pt-BR')} números podem`} perder precisão.</strong>{' '}
            O resultado acima mantém os dígitos originais, mas JavaScript e outras linguagens que usam ponto flutuante de 64 bits leem outro valor. Se for um identificador, use texto entre aspas.
          </p>
          <ul>
            {lossy.map((n) => (
              <li key={n.offset}>
                Linha {n.line}: <span className="code">{n.literal.slice(0, 60)}</span> é lido como <span className="code">{n.readAs}</span>
              </li>
            ))}
          </ul>
          {lossyCount > lossy.length && <p>Mostrando os {lossy.length} primeiros.</p>}
        </div>
      )}
    </div>
  );
}
