import { Activity, useRef, useState, useSyncExternalStore } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { Base64Tool } from './tools/Base64Tool';
import { JsonTool } from './tools/JsonTool';
import { RegexTool } from './tools/RegexTool';
import { useShortcuts } from './useShortcuts';

const TOOLS = [
  { id: 'json', name: 'JSON', glyph: '{ }', Component: JsonTool },
  { id: 'regex', name: 'Regex', glyph: '.*', Component: RegexTool },
  { id: 'base64', name: 'Base64', glyph: '==', Component: Base64Tool },
] as const;

const SHORTCUTS = [
  ['1', 'Abrir JSON'],
  ['2', 'Abrir Regex'],
  ['3', 'Abrir Base64'],
  ['F', 'JSON: formatar'],
  ['M', 'JSON: minificar'],
  ['S', 'Base64: trocar entre codificar e decodificar'],
  ['C', 'Copiar o resultado'],
  ['X', 'Limpar a ferramenta aberta'],
  ['D', 'Alternar tema claro e escuro'],
  ['H', 'Abrir esta lista'],
] as const;

const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
function subscribeToSystemTheme(onChange: () => void) {
  darkQuery.addEventListener('change', onChange);
  return () => darkQuery.removeEventListener('change', onChange);
}

export function App() {
  const [active, setActive] = useState<string>(TOOLS[0].id);
  const systemDark = useSyncExternalStore(subscribeToSystemTheme, () => darkQuery.matches);
  // A escolha vale até recarregar: o app não grava nada no navegador.
  const [chosenDark, setChosenDark] = useState<boolean | null>(null);
  const dark = chosenDark ?? systemDark;
  const { needRefresh: [needRefresh, setNeedRefresh], updateServiceWorker } = useRegisterSW();
  const help = useRef<HTMLDialogElement>(null);

  function toggleTheme() {
    document.documentElement.dataset.theme = dark ? 'light' : 'dark';
    setChosenDark(!dark);
  }
  const openHelp = () => help.current?.showModal();

  useShortcuts({
    ...Object.fromEntries(TOOLS.map((tool, i) => [`Digit${i + 1}`, () => setActive(tool.id)])),
    KeyD: toggleTheme,
    KeyH: openHelp,
  });

  return (
    <>
      <header className="board">
        <div className="board-top">
          <h1>Caixa de Ferramentas</h1>
          <div className="actions">
            <button type="button" onClick={openHelp} aria-keyshortcuts="Alt+Shift+H">Atalhos</button>
            <button type="button" onClick={toggleTheme} aria-keyshortcuts="Alt+Shift+D">
              {dark ? 'Tema claro' : 'Tema escuro'}
            </button>
          </div>
        </div>
        <nav aria-label="Ferramentas">
          {TOOLS.map((tool, i) => (
            <button
              key={tool.id}
              type="button"
              className="plate"
              aria-current={active === tool.id ? 'page' : undefined}
              aria-keyshortcuts={`Alt+Shift+${i + 1}`}
              onClick={() => setActive(tool.id)}
            >
              <span className="glyph" aria-hidden="true">{tool.glyph}</span>
              {tool.name}
            </button>
          ))}
        </nav>
      </header>

      {needRefresh && (
        <div className="update" role="status">
          <p>Há uma versão nova. Atualizar recarrega a página e apaga o que está digitado.</p>
          <button type="button" onClick={() => void updateServiceWorker(true)}>Atualizar</button>
          <button type="button" onClick={() => setNeedRefresh(false)}>Agora não</button>
        </div>
      )}

      <main>
        {TOOLS.map(({ id, Component }) => (
          // Activity mantém o texto digitado ao trocar de ferramenta e desliga atalhos e workers da que está oculta.
          <Activity key={id} mode={active === id ? 'visible' : 'hidden'}>
            <Component />
          </Activity>
        ))}
      </main>

      <footer>
        <p>Tudo roda neste navegador. O que você digita não é salvo nem enviado, e some ao recarregar a página.</p>
      </footer>

      <dialog ref={help} aria-labelledby="titulo-atalhos">
        <h2 id="titulo-atalhos">Atalhos de teclado</h2>
        <dl>
          {SHORTCUTS.map(([key, description]) => (
            <div key={key}>
              <dt><kbd>Alt</kbd> <kbd>Shift</kbd> <kbd>{key}</kbd></dt>
              <dd>{description}</dd>
            </div>
          ))}
        </dl>
        <form method="dialog"><button>Fechar</button></form>
      </dialog>
    </>
  );
}
