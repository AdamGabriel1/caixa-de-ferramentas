import { useState } from 'react';
import { useShortcuts } from '../lib/useShortcuts';

/** Acima disso o navegador trava ao desenhar o texto. A cópia sempre leva tudo. */
export const DISPLAY_LIMIT = 200_000;

export function CopyButton({ text, pending, label = 'Copiar' }: { text: string; pending: boolean; label?: string }) {
  const [feedback, setFeedback] = useState({ text: '', message: '' });

  async function copy() {
    if (!text || pending) return; // nunca copia um resultado desatualizado
    try {
      await navigator.clipboard.writeText(text);
      setFeedback({ text, message: 'Copiado' });
    } catch {
      setFeedback({ text, message: 'O navegador bloqueou a cópia. Selecione o texto e use Ctrl+C.' });
    }
  }
  useShortcuts({ KeyC: copy });

  return (
    <>
      <span role="status" className="feedback">{feedback.text === text && feedback.message}</span>
      <button type="button" onClick={copy} disabled={!text || pending} aria-keyshortcuts="Alt+Shift+C">{label}</button>
    </>
  );
}

export function Output({ label, text, pending, placeholder }: { label: string; text: string; pending: boolean; placeholder: string }) {
  return (
    <section className="pane">
      <div className="pane-head">
        <label htmlFor={`saida-${label}`}>{label}</label>
        <CopyButton text={text} pending={pending} />
      </div>
      <textarea
        id={`saida-${label}`}
        className="code"
        readOnly
        aria-busy={pending}
        value={text.slice(0, DISPLAY_LIMIT)}
        placeholder={placeholder}
        spellCheck={false}
      />
      {text.length > DISPLAY_LIMIT && (
        <p className="note">
          Mostrando os primeiros {DISPLAY_LIMIT.toLocaleString('pt-BR')} caracteres de {text.length.toLocaleString('pt-BR')}. Copiar leva o texto inteiro.
        </p>
      )}
    </section>
  );
}
