# Caixa de Ferramentas

Ferramentas de imagem, PDF e texto que rodam inteiras no navegador. Sem backend, sem analytics e com uso offline.

| Ferramenta | O que faz |
|---|---|
| Imagens | Converte entre JPEG, PNG e WebP, comprime, redimensiona e baixa em ZIP |
| PDF | Junta, divide, reordena, gira e exclui páginas |
| JSON | Formata, minifica e valida, com linha e coluna do erro |
| Regex | Destaca correspondências e grupos, com limite de 1 segundo |
| Base64 | Codifica e decodifica texto UTF-8 e arquivos |

## Privacidade e segurança

- Arquivos e textos não são enviados nem salvos. O navegador guarda só os arquivos do próprio app, para uso offline.
- Nenhum script, fonte ou serviço de terceiros é carregado. As bibliotecas vão junto com o site.
- A política de segurança (CSP) usa `connect-src 'none'`, que impede a página de abrir conexões. Os Web Workers não herdam essa regra no GitHub Pages. O único que busca algo é o do pdf.js, e só arquivos deste site.
- O conteúdo digitado nunca é executado: não há `eval`, e tudo aparece como texto.
- **Base64 não é criptografia.** Qualquer pessoa decodifica sem senha.

## Desenvolvimento

Requer Node.js 22.22 ou mais recente.

```bash
npm ci
npm run dev        # desenvolvimento
npm test           # testes da lógica
npm run build      # verifica os tipos e gera dist/
```

Testes no navegador, sobre a versão de produção:

```bash
npx playwright install chromium   # só na primeira vez
npm run test:e2e
```

A CSP e o modo offline só existem na versão de produção: `npm run build && npm run preview`.

## Publicar no GitHub Pages

1. Crie um repositório no GitHub.
2. Em **Settings > Pages > Source**, escolha **GitHub Actions**.
3. Envie o código para a branch `main`.

O workflow `deploy.yml` roda os testes e só publica se todos passarem. O caminho do site vem do nome do repositório (`base.ts`). Para testar outro nome no seu computador:

```bash
GITHUB_REPOSITORY=usuario/outro-nome npm run build
```

## Estrutura

```
base.ts                 caminho do site a partir do nome do repositório
src/App.tsx             menu, rotas, tema, atalhos e aviso de versão nova
src/Home.tsx            busca e lista de ferramentas
src/tools/registry.ts   registro único: alimenta menu, busca, rotas e atalhos
src/tools/<nome>/       uma ferramenta por pasta, com tela, lógica, worker e testes
src/components/         arrastar arquivos, progresso, erro, download, ZIP e resultado
src/lib/                execução em workers, arquivos e atalhos
e2e/                    testes no navegador
```

## Como adicionar uma ferramenta

Exemplo com uma ferramenta que conta palavras.

**1. Crie `src/tools/palavras/index.tsx`** com um componente exportado como padrão:

```tsx
import { useState } from 'react';

export default function WordTool() {
  const [text, setText] = useState('');
  return (
    <div className="tool">
      <h2>Contar palavras</h2>
      <label htmlFor="palavras-texto">Texto</label>
      <textarea id="palavras-texto" className="code" value={text} onChange={(e) => setText(e.target.value)} />
      <p role="status">{text.split(/\s+/).filter(Boolean).length} palavras</p>
    </div>
  );
}
```

**2. Registre em `src/tools/registry.ts`.** O `id` precisa ser igual ao nome da pasta:

```ts
{
  id: 'palavras',
  name: 'Palavras',
  description: 'Contar palavras de um texto',
  keywords: 'texto contador tamanho',
  glyph: 'Aa',
  shortcuts: [],
  Component: lazy(() => import('./palavras')),
},
```

Menu, busca, endereço (`#/palavras`), atalho numérico e uso offline passam a funcionar sem outra mudança. O número do atalho segue a ordem do registro.

**3. Se o processamento for pesado**, crie um worker na pasta da ferramenta:

```ts
// palavras.worker.ts
import { serve } from '../../lib/workerHost';
serve((text: string) => text.split(/\s+/).filter(Boolean).length);
```

- `useJob`: recalcula enquanto a pessoa digita, como em `json/index.tsx`
- `runJob`: executa ao clicar, com progresso e cancelamento, como em `imagens/index.tsx`
- `UserError`: lance no worker para mostrar uma mensagem escrita para a pessoa

**4. Escreva os testes:** a lógica em `src/tools/palavras/palavras.test.ts` e a tela em `e2e/palavras.spec.ts`.

## Atalhos

Todos usam <kbd>Alt</kbd> + <kbd>Shift</kbd> e a tecla:

| Tecla | Ação |
|---|---|
| 1 a 5 | Abrir Imagens, PDF, JSON, Regex ou Base64 |
| P | Procurar ferramenta |
| D | Alternar o tema |
| H | Mostrar os atalhos, inclusive os da ferramenta aberta |
| C | Copiar o resultado (JSON, Regex e Base64) |
| X | Limpar a ferramenta aberta |
| F, M | JSON: formatar ou minificar |
| S | Base64: trocar entre codificar e decodificar |

## Limitações

**Gerais**
- O trabalho aberto some ao recarregar a página, e a escolha de tema também.
- Arquivos perto dos limites podem faltar memória em celulares simples.
- Requer um navegador atualizado, de 2024 em diante.

**Imagens**
- Até 50 imagens por vez, com 50 MB e 60 megapixels cada.
- Os metadados são removidos: data, câmera, local e perfil de cor. As cores de fotos com perfil especial podem mudar um pouco.
- JPEG não tem transparência: as áreas transparentes ficam brancas.
- De imagens animadas, só o primeiro quadro é mantido.
- PNG não tem ajuste de qualidade. Comprimir de novo um arquivo já otimizado pode deixá-lo maior, e a tela mostra a diferença.
- Alguns navegadores, como o Safari, não gravam WebP. O app avisa quando isso acontece.

**PDF**
- Até 100 MB e 1.000 páginas no total.
- PDFs com senha ou proteção contra edição são recusados.
- Assinaturas digitais perdem a validade, porque o resultado é um arquivo novo.
- Metadados, marcadores e anexos não são copiados. Formulários viram texto fixo, e links entre páginas param de funcionar.
- Páginas excluídas não vão para o arquivo novo. Mas, se o PDF original compartilha recursos entre páginas, uma imagem ou fonte da página excluída pode continuar dentro do arquivo. Não use a exclusão como única forma de apagar dados sigilosos.
- Offline, a prévia de PDFs em chinês, japonês ou coreano sem fonte embutida pode aparecer incompleta na primeira vez. O arquivo gerado não é afetado.

**Texto**
- JSON: até 10 milhões de caracteres. A formatação mantém os dígitos originais e avisa quando um número grande perderia precisão ao ser lido em JavaScript.
- Regex: usa o motor do navegador, que pode diferir de PCRE, Python ou Go. Mostra até 1.000 correspondências, com detalhes das 100 primeiras.
- Base64: arquivos de até 10 MB.
- Resultados longos aparecem cortados em 200 mil caracteres. Copiar leva tudo.

## Decisões

- **Validador de JSON próprio.** `JSON.parse` nem sempre informa a posição do erro, e passar por `JSON.stringify` altera números grandes e descarta chaves repetidas. Um teste compara 20 mil entradas com `JSON.parse`.
- **Um worker por tarefa.** Uma regex ou conversão em andamento só para quando o worker é encerrado. Isso dá o limite de tempo e o botão Cancelar.
- **Ferramentas abertas continuam montadas.** Trocar de ferramenta não perde o trabalho.
- **Cópia isolada de páginas de PDF.** O pdf-lib segue links e formulários e levaria junto páginas excluídas. O app corta essas ligações antes de copiar.
- **Atualização com confirmação.** Recarregar sozinho apagaria o trabalho aberto.
- **`overrides` no `package.json`.** O `workbox-build` pede uma versão do `glob` com falhas conhecidas. Ele só é usado no build. Remova quando o Workbox atualizar.

## Licença

MIT. Veja [LICENSE](LICENSE).
