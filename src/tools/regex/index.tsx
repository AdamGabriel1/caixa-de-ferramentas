import { Fragment, useMemo, useRef, useState, type ReactNode } from 'react';
import { groupNames, MAX_MATCHES, type Range, type RegexJob, type RegexResult } from './regex';
import { useJob } from '../../lib/useJob';
import { CopyButton, DISPLAY_LIMIT } from '../../components/Output';
import { useShortcuts } from '../../lib/useShortcuts';

const FLAGS = [
  ['g', 'todas as ocorrências'],
  ['i', 'ignorar maiúsculas'],
  ['m', '^ e $ por linha'],
  ['s', 'ponto inclui quebra de linha'],
  ['u', 'Unicode'],
  ['v', 'Unicode com conjuntos'],
  ['y', 'só na posição inicial'],
] as const;
const TIME_LIMIT = {
  ms: 1000,
  message: 'Interrompida após 1 segundo. Repetições aninhadas, como (a+)+, costumam causar isso.',
};
const createWorker = () => new Worker(new URL('./regex.worker.ts', import.meta.url), { type: 'module' });
const NO_MATCHES: Range[][] = [];
const DETAILS_LIMIT = 100;
const VALUE_LIMIT = 200;

export default function RegexTool() {
  const [pattern, setPattern] = useState('');
  const [flags, setFlags] = useState('g');
  const [text, setText] = useState('');
  const patternInput = useRef<HTMLInputElement>(null);

  const job = useMemo((): RegexJob | null => (pattern ? { pattern, flags, text } : null), [pattern, flags, text]);
  const { done, pending } = useJob<RegexJob, RegexResult>(createWorker, job, TIME_LIMIT);

  function toggleFlag(flag: string) {
    // u e v não podem ser usadas juntas.
    const rest = flag === 'u' ? flags.replace('v', '') : flag === 'v' ? flags.replace('u', '') : flags;
    setFlags(rest.includes(flag) ? rest.replace(flag, '') : rest + flag);
  }
  function clear() {
    setPattern('');
    setText('');
    patternInput.current?.focus();
  }
  useShortcuts({ KeyX: clear });

  // As posições só valem para o texto que foi executado, que pode não ser mais o digitado.
  const result: RegexResult | undefined = done?.error ? { ok: false, message: done.error } : done?.output;
  const matches = result?.ok ? result.matches : NO_MATCHES;
  const source = done?.input.text ?? '';
  const values = useMemo(() => matches.map((m) => source.slice(...m[0]!)).join('\n'), [matches, source]);

  return (
    <div className="tool">
      <h2>Testar expressão regular</h2>
      <div className="pane">
        <div className="pane-head">
          <label htmlFor="regex-padrao">Expressão regular, sem as barras</label>
          <button type="button" onClick={clear} disabled={!pattern && !text}>Limpar</button>
        </div>
        <input
          id="regex-padrao"
          ref={patternInput}
          className="code"
          value={pattern}
          onChange={(e) => setPattern(e.target.value)}
          placeholder="(?<ano>\d{4})-(?<mes>\d{2})"
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          aria-invalid={result?.ok === false}
          aria-describedby="regex-status"
        />
        <fieldset className="flags">
          <legend className="sr-only">Flags</legend>
          {FLAGS.map(([flag, description]) => (
            <label key={flag} className="inline">
              <input type="checkbox" checked={flags.includes(flag)} onChange={() => toggleFlag(flag)} />
              <span><strong className="code">{flag}</strong> {description}</span>
            </label>
          ))}
        </fieldset>
      </div>

      <div id="regex-status" role="status">
        {result?.ok === false && <p className="message error">{result.message}</p>}
        {result?.ok && (
          <p className={matches.length ? 'message ok' : 'message'}>
            {matches.length === 0 && 'Nenhuma correspondência.'}
            {matches.length === 1 && '1 correspondência.'}
            {matches.length > 1 && `${matches.length.toLocaleString('pt-BR')} correspondências.`}
            {result.truncated && ` A busca parou no limite (até ${MAX_MATCHES.toLocaleString('pt-BR')}). Pode haver mais.`}
          </p>
        )}
      </div>

      <div className="panes">
        <section className="pane">
          <div className="pane-head"><label htmlFor="regex-texto">Texto de teste</label></div>
          <textarea
            id="regex-texto"
            className="code"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Cole o texto onde a expressão será procurada."
            spellCheck={false}
          />
        </section>
        <section className="pane">
          <div className="pane-head">
            <h3 id="regex-destaque">Destaque</h3>
            <CopyButton text={values} pending={pending} label="Copiar correspondências" />
          </div>
          <pre className="code" tabIndex={0} role="region" aria-labelledby="regex-destaque">
            {done ? highlight(source, matches) : <span className="note">As correspondências aparecem marcadas aqui.</span>}
          </pre>
          {source.length > DISPLAY_LIMIT && (
            <p className="note">Mostrando os primeiros {DISPLAY_LIMIT.toLocaleString('pt-BR')} caracteres.</p>
          )}
        </section>
      </div>

      {matches.length > 0 && <Groups matches={matches} source={source} names={groupNames(done!.input.pattern)} />}
    </div>
  );
}

function highlight(source: string, matches: Range[][]): ReactNode[] {
  const text = source.slice(0, DISPLAY_LIMIT);
  const parts: ReactNode[] = [];
  let last = 0;
  matches.forEach((match, i) => {
    const [start, end] = match[0]!;
    if (start > text.length) return;
    parts.push(
      text.slice(last, start),
      <mark key={i} className={start === end ? 'empty' : undefined}>{text.slice(start, end)}</mark>,
    );
    last = end;
  });
  parts.push(text.slice(last));
  return parts;
}

function Groups({ matches, source, names }: { matches: Range[][]; source: string; names: (string | null)[] }) {
  return (
    <section className="pane">
      <h3>Correspondências e grupos</h3>
      <div className="table-scroll" tabIndex={0} role="region" aria-label="Tabela de correspondências e grupos">
        <table>
          <thead>
            <tr><th scope="col">Item</th><th scope="col">Posição</th><th scope="col">Valor</th></tr>
          </thead>
          <tbody>
            {matches.slice(0, DETAILS_LIMIT).map((match, i) => (
              <Fragment key={i}>
                {match.map((range, group) => (
                  <tr key={group} className={group === 0 ? 'match-row' : undefined}>
                    <th scope="row">
                      {group === 0 ? `Correspondência ${i + 1}` : `Grupo ${group}${names[group - 1] ? `: ${names[group - 1]}` : ''}`}
                    </th>
                    <td>{range ? `${range[0]} a ${range[1]}` : ''}</td>
                    <td><Value range={range} source={source} /></td>
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      {matches.length > DETAILS_LIMIT && <p className="note">A tabela mostra as {DETAILS_LIMIT} primeiras correspondências.</p>}
    </section>
  );
}

function Value({ range, source }: { range: Range; source: string }) {
  if (!range) return <span className="note">não participou</span>;
  const [start, end] = range;
  if (start === end) return <span className="note">vazio</span>;
  return (
    <span className="code value">
      {source.slice(start, Math.min(end, start + VALUE_LIMIT))}
      {end - start > VALUE_LIMIT && '…'}
    </span>
  );
}
