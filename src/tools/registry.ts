import { lazy, type ComponentType } from 'react';

export interface Tool {
  /** Endereço (#/id) e nome da pasta em src/tools. */
  id: string;
  name: string;
  description: string;
  /** Outras palavras que levam a esta ferramenta na busca. */
  keywords: string;
  /** Símbolo curto mostrado no menu. */
  glyph: string;
  /** Tecla (junto de Alt+Shift) e o que ela faz nesta ferramenta. */
  shortcuts: [key: string, description: string][];
  Component: ComponentType;
}

/** Fonte única do menu, da busca, das rotas e da lista de atalhos. */
export const TOOLS: Tool[] = [
  {
    id: 'imagens',
    name: 'Imagens',
    description: 'Converter, comprimir e redimensionar JPEG, PNG e WebP',
    keywords: 'foto imagem jpg reduzir tamanho diminuir zip',
    glyph: 'px',
    shortcuts: [['X', 'Limpar']],
    Component: lazy(() => import('./imagens')),
  },
  {
    id: 'pdf',
    name: 'PDF',
    description: 'Juntar, dividir, reordenar, girar e excluir páginas',
    keywords: 'unir mesclar separar extrair remover rotacionar documento',
    glyph: '¶',
    shortcuts: [['X', 'Limpar']],
    Component: lazy(() => import('./pdf')),
  },
  {
    id: 'json',
    name: 'JSON',
    description: 'Formatar, minificar e validar, com a posição do erro',
    keywords: 'texto identar indentar beautify pretty validador',
    glyph: '{ }',
    shortcuts: [['F', 'Formatar'], ['M', 'Minificar'], ['C', 'Copiar'], ['X', 'Limpar']],
    Component: lazy(() => import('./json')),
  },
  {
    id: 'regex',
    name: 'Regex',
    description: 'Testar expressões regulares, com destaque e grupos',
    keywords: 'texto expressao regular regexp padrao buscar',
    glyph: '.*',
    shortcuts: [['C', 'Copiar correspondências'], ['X', 'Limpar']],
    Component: lazy(() => import('./regex')),
  },
  {
    id: 'base64',
    name: 'Base64',
    description: 'Codificar e decodificar textos e arquivos',
    keywords: 'texto encode decode converter data url',
    glyph: '==',
    shortcuts: [['S', 'Trocar entre codificar e decodificar'], ['C', 'Copiar'], ['X', 'Limpar']],
    Component: lazy(() => import('./base64')),
  },
];

const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Todas as palavras precisam aparecer, sem diferenciar acentos nem maiúsculas. */
export function searchTools(query: string, tools = TOOLS): Tool[] {
  const words = plain(query).split(/\s+/).filter(Boolean);
  return tools.filter((tool) => {
    const text = plain(`${tool.name} ${tool.description} ${tool.keywords}`);
    return words.every((word) => text.includes(word));
  });
}
