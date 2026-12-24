import { useState, type RefObject } from 'react';
import { Link, useNavigate } from 'react-router';
import { searchTools } from './tools/registry';

export function Home({ searchInput }: { searchInput: RefObject<HTMLInputElement | null> }) {
  const [query, setQuery] = useState('');
  const navigate = useNavigate();
  const found = searchTools(query);

  return (
    <div className="tool">
      <form
        role="search"
        className="pane"
        onSubmit={(event) => {
          event.preventDefault();
          if (query.trim() && found[0]) void navigate(`/${found[0].id}`);
        }}
      >
        <label htmlFor="busca"><strong>O que você precisa fazer?</strong></label>
        <input
          id="busca"
          ref={searchInput}
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="formatar json"
          autoComplete="off"
          aria-keyshortcuts="Alt+Shift+P"
        />
      </form>
      <ul className="tool-list">
        {found.map((tool) => (
          <li key={tool.id}>
            <Link to={`/${tool.id}`}>
              <span className="glyph" aria-hidden="true">{tool.glyph}</span>
              <span><strong>{tool.name}</strong><br />{tool.description}</span>
            </Link>
          </li>
        ))}
      </ul>
      <p role="status">{found.length === 0 && 'Nenhuma ferramenta encontrada. Tente outra palavra.'}</p>
    </div>
  );
}
