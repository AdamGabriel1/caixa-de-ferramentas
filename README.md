# Caixa de Ferramentas

Ferramentas para programadores que rodam inteiras no navegador, sem backend e com uso offline.

| Ferramenta | O que faz |
|---|---|
| JSON | Formata, minifica e valida, com linha e coluna do erro. Avisa sobre números que podem perder precisão |
| Regex | Destaca as correspondências e lista os grupos, com nome e posição. Interrompe expressões lentas após 1 segundo |
| Base64 | Codifica e decodifica texto UTF-8 e arquivos de até 10 MB. Aceita o formato para URL |

## Privacidade e segurança

- O que você digita não é salvo nem enviado. O navegador guarda só os arquivos do próprio app, para uso offline.
- A política de segurança da página (CSP) usa `connect-src 'none'`, que bloqueia `fetch`, XHR e WebSocket no app publicado.
- O conteúdo digitado nunca é executado: não há `eval`, e tudo aparece como texto.
- A escolha de tema também não é gravada. Ao recarregar, o app volta a seguir o sistema.
- **Base64 não é criptografia.** Qualquer pessoa decodifica sem senha.

## Atalhos

Todos usam <kbd>Alt</kbd> + <kbd>Shift</kbd> e a tecla:

| Tecla | Ação |
|---|---|
| 1, 2, 3 | Abrir JSON, Regex ou Base64 |
| F, M | JSON: formatar ou minificar |
| S | Base64: trocar entre codificar e decodificar |
| C | Copiar o resultado |
| X | Limpar a ferramenta aberta |
| D | Alternar o tema |
| H | Mostrar os atalhos |

## Desenvolvimento

Requer Node.js 22.12 ou mais recente.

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

A CSP e o modo offline só existem na versão de produção. Para vê-los, use `npm run build && npm run preview`.

## Publicar no GitHub Pages

1. Crie um repositório no GitHub.
2. Em **Settings > Pages > Source**, escolha **GitHub Actions**.
3. Envie o código para a branch `main`.

O workflow `deploy.yml` roda os testes e só publica se todos passarem. Pull requests são testados, mas não publicados. Os caminhos são relativos, então qualquer nome de repositório funciona.

## Estrutura

```
src/lib/      lógica pura, com testes ao lado
src/tools/    uma tela por ferramenta
src/App.tsx   navegação, tema, atalhos e aviso de atualização
e2e/          testes no navegador
```

## Decisões

**Validador de JSON próprio.** A mensagem de erro de `JSON.parse` muda entre navegadores e nem sempre traz a posição. Além disso, passar por `JSON.parse` e `JSON.stringify` altera números grandes e descarta chaves repetidas. O validador muda só os espaços. Um teste compara 20 mil entradas com `JSON.parse`.

**Um Web Worker por execução de regex.** JavaScript não interrompe uma regex em andamento. Encerrar o worker é a única forma, e a página continua respondendo. O worker devolve só posições, para não copiar trechos grandes.

**Atualização com confirmação.** Recarregar sozinho apagaria o que está digitado, então o app pergunta antes.

## Limites

- A regex segue o motor do navegador usado. A sintaxe pode diferir de PCRE, Python ou Go.
- São mostradas até 1.000 correspondências, com detalhes das 100 primeiras.
- Resultados longos aparecem cortados em 200 mil caracteres. O botão Copiar leva tudo.
- Requer um navegador atualizado, de 2024 em diante.
