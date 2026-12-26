# Vista de diffs com o @codemirror/merge

A vista de diffs usa o `@codemirror/merge` 6.13.0 (MIT), com os blocos calculados pelo Git entregues já feitos. A decisão assenta nas medições do protótipo descartável (branch `prototype/vista-de-diffs`, [#3](https://github.com/0lavo/crivo/issues/3)) nas diffs do claude-config #1 e do tauri #7535. O `prototipo/medicao/cm.js` dessa branch é a referência.

Os blocos não podem ser calculados pela biblioteca: ela muda o sítio a inserções repetidas e junta alterações separadas por linhas curtas, e a diff deixa de ser a do Git. Com os blocos do Git, 87 ficheiros reais e 18 casos-limite não mostram nenhuma linha a mais, a menos ou trocada (verificado no PC). Os dois números de linha, o botão por bloco, o Ctrl+A e repor a posição funcionam sem alterar o código da biblioteca. Expandir o contexto ao clicar também mantém as linhas e os dois números certos: 409 cliques, no início, no meio e no fim, em 87 ficheiros reais e 11 casos (verificado no PC).

## Metas

As originais da [#3](https://github.com/0lavo/crivo/issues/3), sem ajustes. Antes de medir no portátil fixaram-se as que faltavam (501 a 1000 linhas e o que é bloquear a app). Para os ficheiros que começam abertos:

- Abrir até 500 linhas alteradas: menos de 200 ms. De 501 a 1000: menos de 1 s.
- Scroll: p95 abaixo de 33 ms e sem paragens acima de 100 ms.
- O tempo de abrir conta até o texto estar legível, se as cores chegarem depois sem paragens acima de 100 ms; senão, até às cores.

Os ficheiros maiores e o ficheiro inteiro contam à parte: podem ser mais lentos, mas sem paragens acima de 500 ms.

## Resultados

Edge 159, uma medição por ficheiro em cada corrida. PC: Ryzen 7 5700G, 15 GB. Portátil: i5-1135G7, 8 GB, ligado à corrente. Tempos em ms.

| | PC | Portátil, 1.ª | Portátil, 2.ª |
|---|---|---|---|
| Abrir, até 500 alteradas (14 ficheiros): mediana / pior | 34 / 122 | 85 / **245** | 79 / 165 |
| Abrir, 501 a 1000 (3 ficheiros): mediana / pior | 52 / 54 | 99 / 197 | 130 / 158 |
| Scroll, só blocos: pior p95 / pior paragem | 6 / 18 | 17 / 67 | 17 / 67 |
| Scroll, ficheiro inteiro: pior p95 / pior paragem | 12 / 36 | 17 / 100 | 17 / 83 |
| Pior paragem ao abrir, qualquer ficheiro | 101 | 147 | 166 |
| Pior paragem ao passar a ficheiro inteiro | 16 | 91 | 34 |

No portátil, o `.gitignore` e um ficheiro da série sintética têm um p95 de 33 ou 34 ms no scroll só com blocos. São medições de um único frame, sem nada para percorrer, e não contam.

## Exceções

O `core/tauri/src/test/mock_runtime.rs` (142 linhas alteradas) demorou 245 ms a abrir na 1.ª corrida do portátil e 91 ms na 2.ª: falha a meta de 200 ms numa delas. Fica como exceção e a meta não muda. Volta a ser medido na app ([#6](https://github.com/0lavo/crivo/issues/6)).

Um `package-lock.json` com 30 000 linhas todas mudadas começa fechado ([#8](https://github.com/0lavo/crivo/issues/8)) e só para a app quando carrego em "show". Chegou a ser uma exceção à meta dos 500 ms, com 650 a 710 ms no "show" e cerca de 650 ms no "Whole file" (PC). Com as linhas a partir ([#36](https://github.com/0lavo/crivo/issues/36)) mede 376 ms no "show" e 432 ms no "Whole file" (PC, uma corrida; no portátil está por medir): cumpre a meta. A meta não muda.

Medido outra vez no PC com as marcas por bloco ([#13](https://github.com/0lavo/crivo/issues/13)), três a seis corridas, na maior paragem. No `package-lock.json` de 30 000 linhas: abrir o repositório 71 a 73 ms, "show" 642 a 751 ms, "Whole file" 569 a 622 ms. No mesmo ficheiro com uma linha em cada cinco mudada (6000 blocos): abrir o repositório 67 a 70 ms, "show" até 76 ms, "Whole file" sem paragens acima de 50 ms. As metas não mudam.

## Porque saíram as outras

- **`@git-diff-view/svelte`:** falha a meta de abrir em dois ficheiros que começam abertos, `window.rs` (456 alteradas: 436 a 602 ms no portátil) e `manager.rs` (221: 295 a 362 ms). Passar a ficheiro inteiro parou a app 509 a 902 ms nesses dois e 981 a 1161 ms no `lib.rs` (1270). Desenha todas as linhas de uma vez. No portátil só correu nestes três ficheiros.
- **`@pierre/diffs`:** mostra um só número de linha e o MVP pede os dois. Saiu antes de ir ao portátil.

A primeira medição desta issue estava distorcida (o protótipo deixava a biblioteca adivinhar a linguagem) e não conta.

## Limites conhecidos

- A barra de linhas escondidas no fim do ficheiro conta uma linha a mais: inclui a linha vazia que o `cm.js` esconde. Corrigir na [#6](https://github.com/0lavo/crivo/issues/6).
- Cada clique numa barra abre a região escondida toda, não por partes.
- Os blocos removidos com mais de 3000 caracteres não têm cores.
- As linhas removidas são coloridas sem o ficheiro à volta: podem ter menos cores do que a mesma linha no ficheiro novo.
- As linhas removidas não fazem parte do documento do editor: o Ctrl+A e copiar não as levam, e a pesquisa ([#12](https://github.com/0lavo/crivo/issues/12)) tem de as procurar à parte.
- O editor só desenha as linhas visíveis: o que precisar de todas as linhas usa o estado do editor, não o HTML.

## Consequências

- Os totais de `+` e `−` e as marcas por bloco vêm sempre dos blocos do Git, mesmo que a biblioteca junte alterações.
- A solução depende de dois pormenores internos da 6.13.0: substituir o valor inicial do campo dos blocos e levantar o limite de 2000 linhas removidas, acima do qual mostra texto errado. A versão fica fixa; ao atualizar, repetir a verificação linha a linha (`verificar-cm.cjs`).

Medido outra vez no PC com as linhas a partir em vez de scroll horizontal ([#36](https://github.com/0lavo/crivo/issues/36)), uma corrida, app final. Ficheiros do `repo-tauri` e da série sintética: scroll p95 7 a 10 ms, nenhuma paragem acima de 50 ms. `package-lock.json` de 30 000 linhas, antes e depois da quebra: "show" 547 e 376 ms de paragem, "Whole file" 588 e 432 ms, scroll p95 130 e 132 ms (pior frame 148 e 160 ms). Fica: num ficheiro desse tamanho a meta é não parar mais de 500 ms, e não para. O p95 do lockfile é alto antes e depois, por isso não vem da quebra.

Medido outra vez no PC com as opções de memória do WebView2 ([ADR 0006](0006-terminal-com-xterm-e-pty.md)), alternando a mesma build com e sem elas. No `package-lock.json` de 30 000 linhas, sete corridas de cada: "show" 376 a 413 ms com e 374 a 393 sem, "Whole file" 374 a 472 ms com e 372 a 436 sem. Ficheiros do `repo-tauri`, duas corridas: abrir abaixo de 30 ms, scroll p95 até 9 ms, pior frame 19 ms. As metas cumprem-se.
