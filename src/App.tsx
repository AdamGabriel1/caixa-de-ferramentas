import { Activity, Suspense, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { HashRouter, Link, NavLink, useLocation, useNavigate } from 'react-router';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { ErrorBoundary } from './components/feedback';
import { Home } from './Home';
import { useShortcuts } from './lib/useShortcuts';
import { TOOLS } from './tools/registry';

const SITE = 'Caixa de Ferramentas';

const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
function subscribeToSystemTheme(onChange: () => void) {
  darkQuery.addEventListener('change', onChange);
  return () => darkQuery.removeEventListener('change', onChange);
}

export function App() {
  return <HashRouter><Shell /></HashRouter>;
}

function Shell() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const id = pathname.replace(/^\/|\/$/g, '');
  const tool = TOOLS.find((candidate) => candidate.id === id);

  // As ferramentas já abertas continuam montadas, para não perder o trabalho ao navegar.
  const [opened, setOpened] = useState<string[]>([]);
  if (tool && !opened.includes(tool.id)) setOpened([...opened, tool.id]);

  const systemDark = useSyncExternalStore(subscribeToSystemTheme, () => darkQuery.matches);
  // A escolha vale até recarregar: o app não grava nada no navegador.
  const [chosenDark, setChosenDark] = useState<boolean | null>(null);
  const dark = chosenDark ?? systemDark;
  const { needRefresh: [needRefresh, setNeedRefresh], updateServiceWorker } = useRegisterSW();
  const help = useRef<HTMLDialogElement>(null);
  const main = useRef<HTMLElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const focusSearch = useRef(false);
  const lastPath = useRef(pathname);

  useEffect(() => {
    document.title = tool ? `${tool.name} | ${SITE}` : SITE;
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    // Leva leitores de tela e teclado ao conteúdo novo.
    (focusSearch.current ? searchInput : main).current?.focus();
    focusSearch.current = false;
    window.scrollTo(0, 0);
  }, [pathname, tool]);

  useEffect(() => {
    // Soltar um arquivo fora da área abriria o arquivo no lugar do app.
    const ignoreFiles = (event: DragEvent) => {
      if (event.dataTransfer?.types.includes('Files')) event.preventDefault();
    };
    window.addEventListener('dragover', ignoreFiles);
    window.addEventListener('drop', ignoreFiles);
    return () => {
      window.removeEventListener('dragover', ignoreFiles);
      window.removeEventListener('drop', ignoreFiles);
    };
  }, []);

  function toggleTheme() {
    document.documentElement.dataset.theme = dark ? 'light' : 'dark';
    setChosenDark(!dark);
  }
  function openSearch() {
    if (id === '') return searchInput.current?.focus();
    focusSearch.current = true;
    void navigate('/');
  }
  const openHelp = () => help.current?.showModal();

  useShortcuts({
    ...Object.fromEntries(TOOLS.slice(0, 9).map((item, i) => [`Digit${i + 1}`, () => void navigate(`/${item.id}`)])),
    KeyP: openSearch,
    KeyD: toggleTheme,
    KeyH: openHelp,
  });

  const shortcutGroups: [string, [string, string][]][] = [
    ['Em qualquer lugar', [
      ...TOOLS.slice(0, 9).map((item, i): [string, string] => [String(i + 1), `Abrir ${item.name}`]),
      ['P', 'Procurar ferramenta'],
      ['D', 'Alternar tema claro e escuro'],
      ['H', 'Abrir esta lista'],
    ]],
    ...(tool?.shortcuts.length ? [[tool.name, tool.shortcuts] as [string, [string, string][]]] : []),
  ];

  return (
    <>
      <header className="board">
        <div className="board-top">
          <h1><Link to="/">{SITE}</Link></h1>
          <div className="actions">
            <button type="button" onClick={openHelp} aria-keyshortcuts="Alt+Shift+H">Atalhos</button>
            <button type="button" onClick={toggleTheme} aria-keyshortcuts="Alt+Shift+D">
              {dark ? 'Tema claro' : 'Tema escuro'}
            </button>
          </div>
        </div>
        <nav aria-label="Ferramentas">
          {TOOLS.map((item) => (
            <NavLink key={item.id} to={`/${item.id}`} className="plate">
              <span className="glyph" aria-hidden="true">{item.glyph}</span>
              {item.name}
            </NavLink>
          ))}
        </nav>
      </header>

      {needRefresh && (
        <div className="update" role="status">
          <p>Há uma versão nova. Atualizar recarrega a página e apaga o trabalho aberto.</p>
          <button type="button" onClick={() => void updateServiceWorker(true)}>Atualizar</button>
          <button type="button" onClick={() => setNeedRefresh(false)}>Agora não</button>
        </div>
      )}

      <main ref={main} tabIndex={-1}>
        {id === '' && <Home searchInput={searchInput} />}
        {id !== '' && !tool && (
          <div className="tool">
            <h2>Página não encontrada</h2>
            <p>Este endereço não existe. <Link to="/">Ver todas as ferramentas</Link></p>
          </div>
        )}
        {TOOLS.filter((item) => opened.includes(item.id)).map(({ id: itemId, Component }) => (
          <Activity key={itemId} mode={itemId === id ? 'visible' : 'hidden'}>
            <ErrorBoundary>
              <Suspense fallback={<p role="status">Abrindo…</p>}><Component /></Suspense>
            </ErrorBoundary>
          </Activity>
        ))}
      </main>

      <footer>
        <p>Tudo roda neste aparelho. Seus arquivos e textos não são enviados nem salvos, e somem ao recarregar a página.</p>
      </footer>

      <dialog ref={help} aria-labelledby="titulo-atalhos">
        <h2 id="titulo-atalhos">Atalhos de teclado</h2>
        {shortcutGroups.map(([title, items]) => (
          <section key={title}>
            <h3>{title}</h3>
            <dl>
              {items.map(([key, description]) => (
                <div key={key}>
                  <dt><kbd>Alt</kbd> <kbd>Shift</kbd> <kbd>{key}</kbd></dt>
                  <dd>{description}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
        <form method="dialog"><button>Fechar</button></form>
      </dialog>
    </>
  );
}
