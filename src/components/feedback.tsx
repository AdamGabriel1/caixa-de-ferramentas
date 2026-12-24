import { Component, type ReactNode } from 'react';
import { saveBlob } from '../lib/files';

export function ErrorMessage({ messages }: { messages: string[] }) {
  return (
    <div role="alert">
      {messages.length > 0 && (
        <div className="message error">
          {messages.length === 1 ? <p>{messages[0]}</p> : <ul>{messages.map((message, i) => <li key={i}>{message}</li>)}</ul>}
        </div>
      )}
    </div>
  );
}

export function Progress({ label, done, total, onCancel }: { label: string; done: number; total: number; onCancel: () => void }) {
  return (
    <div className="message progress">
      <label>
        <span role="status">{label}</span>
        <progress value={done} max={total} />
      </label>
      <button type="button" onClick={onCancel}>Cancelar</button>
    </div>
  );
}

export function DownloadButton({ blob, name, children }: { blob: Blob; name: string; children: ReactNode }) {
  return <button type="button" className="primary" onClick={() => saveBlob(blob, name)}>{children}</button>;
}

/** Impede que a falha de uma ferramenta derrube o site inteiro. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div role="alert" className="message error">
        <p>Esta ferramenta não abriu. Verifique a conexão e recarregue a página.</p>
        <button type="button" onClick={() => location.reload()}>Recarregar</button>
      </div>
    );
  }
}
