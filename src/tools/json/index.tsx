import { useDeferredValue, useMemo, useRef, useState } from 'react';
import { locate, processJson } from './json';
import { Output } from '../../components/Output';
import { useShortcuts } from '../../lib/useShortcuts';

const INDENTS = { '2 espaços': '  ', '4 espaços': '    ', Tab: '\t' };
type Indent = keyof typeof INDENTS;

export default function JsonTool() {
  const [text, setText] = useState('');
  const [minify, setMinify] = useState(false);
  const [indent, setIndent] = useState<Indent>('2 espaços');
  const input = useRef<HTMLTextAreaElement>(null);

  const source = useDeferredValue(text);
  const result = useMemo(
    () => (source.trim() ? processJson(source, minify ? null : INDENTS[indent]) : null),
    [source, minify, indent],
  );
  const error = result && !result.ok ? { ...result, ...locate(source, result.offset) } : null;
  const lossy = result?.ok ? result.lossy : [];

  function clear() {
    setText('');
    input.current?.focus();
  }
  function goToError() {
    if (!error || !input.current) return;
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
        <Output label={minify ? 'JSON minificado' : 'JSON formatado'} text={result?.ok ? result.output : ''} placeholder="O resultado aparece aqui." />
      </div>

      <div id="json-status" role="status">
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
            <strong>{lossy.length === 1 ? 'Um número pode' : `${lossy.length.toLocaleString('pt-BR')} números podem`} perder precisão.</strong>{' '}
            O resultado acima mantém os dígitos originais, mas JavaScript e outras linguagens que usam ponto flutuante de 64 bits leem outro valor. Se for um identificador, use texto entre aspas.
          </p>
          <ul>
            {lossy.slice(0, 5).map((n) => (
              <li key={n.offset}>
                Linha {locate(source, n.offset).line}: <span className="code">{n.literal.slice(0, 60)}</span> é lido como <span className="code">{n.readAs}</span>
              </li>
            ))}
          </ul>
          {lossy.length > 5 && <p>Mostrando os 5 primeiros.</p>}
        </div>
      )}
    </div>
  );
}
