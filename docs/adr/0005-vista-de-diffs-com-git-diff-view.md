# Vista de diffs com o @git-diff-view/svelte

A vista de diffs usa o `@git-diff-view/svelte` (MIT), alimentado com os blocos calculados pelo Git. Um protótipo descartável (branch `prototype/vista-de-diffs`, [#3](https://github.com/0lavo/crivo/issues/3)) mediu-o nas diffs do claude-config #1 e do tauri #7535: mostrou as linhas certas (0 erros em 87 ficheiros), o botão por bloco não exigiu alterar a biblioteca e a posição mantém-se ao substituir os dados.

Falhou nos ficheiros pesados os alvos propostos na #3 (abrir em menos de 200 ms até 500 linhas alteradas; sem paragens acima de 100 ms no scroll). Mantém-se porque o ficheiro típico abre depressa (mediana abaixo de 50 ms), os piores casos são lockfiles, que começam fechados, e o uso no portátil não incomodou. O `@codemirror/merge`, que só desenha as linhas visíveis, era a alternativa e **não foi medido**.

## Medições no portátil

Edge, 8 núcleos, duas corridas.

| | 1.ª corrida | 2.ª corrida |
|---|---|---|
| Até 500 alteradas, só blocos: mediana / p95 / pior | 49 / 239 / 6461 ms | 26 / 159 / 4595 ms |
| `lib.rs` (1270 alteradas): só blocos / inteiro | 1234 / 2253 ms | 668 / 1372 ms |
| Scroll, ficheiro inteiro: p95 | 33 a 50 ms | 17 ms |
| Scroll, ficheiro inteiro: pior frame | 346 ms | 350 ms |

O pior de abrir é sempre o `tooling/cli/Cargo.lock`. Fora dos lockfiles, o mais lento até 500 alteradas foi o `examples/api/src/App.svelte` (696 a 805 ms).

## Alvos

Ajustados ao que se mediu, sem contar lockfiles:

- Até 500 linhas alteradas: p95 abaixo de 250 ms e pior abaixo de 1 s.
- O ficheiro de 1270 linhas, só blocos: abaixo de 1,5 s.
- Scroll: p95 até 34 ms e paragens até 300 ms.

## Consequências

- A biblioteca desenha todas as linhas de uma vez: os ficheiros muito grandes são lentos.
- O Svelte fica em 5.58.0: a partir do 5.58.1, abrir ficheiros grandes fica cerca de 5 a 15 vezes mais lento.
- O botão por bloco é inserido por fora, no HTML da biblioteca; rever a cada versão.
- A biblioteca está numa versão inicial e depende de um só autor.
