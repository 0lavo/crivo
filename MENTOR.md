<!--
Regras deste ficheiro (mandam sobre /retomar e /fechar):
- "Onde estamos" e "Próximo passo" são reescritos, não acumulam histórico.
- Só a fase atual tem issues. No fim de cada fase, rever o Caminho antes de criar as da seguinte.
- Se o mentor e as issues não baterem certo, avisar em vez de adivinhar.
-->

# Mentor: Crivo

## Para onde vamos
Ler e perceber, numa app desktop, as diffs do código que o Claude Code escreve. Detalhe em [docs/mvp.md](docs/mvp.md), [decisões](docs/adr/) e [glossário](GLOSSARY.md).

## Onde estamos
Fase 1, ainda na [#3](https://github.com/0lavo/crivo/issues/3): a biblioteca da vista de diffs está por decidir (`@git-diff-view/svelte` corrigido ou `@codemirror/merge`), pelas regras registadas na issue. O CodeMirror já mostra exatamente os blocos do Git. Ainda não há código da app; o protótipo fica na branch `prototype/vista-de-diffs`.

## Próximo passo
Correr a pasta `prototipo/portatil` (só existe no PC, fora do Git) no portátil: `correr.cmd` (cerca de 10 min), trazer o `resultados.txt`, e ler as diffs com `ler.cmd`. Depois: decidir a biblioteca e refazer o ADR 0005 e o PR #16.

## Caminho
- [ ] Fase 1: rever no Crivo as alterações de uma branch, com plano, ordem e marcas  ← atual
  - Marco: depois das marcas por ficheiro ([#9](https://github.com/0lavo/crivo/issues/9)), as issues seguintes são revistas no próprio Crivo
- [ ] Fase 2: comentar para o Claude corrigir, ver por commit e rever um PR do GitHub
- [ ] Fase 3: usar o Claude Code num terminal dentro do Crivo
- [ ] Mais tarde: atualização automática, tarefas, plugins em falta, outros agentes, distribuição

## Bloqueios e dúvidas
- [PR #16](https://github.com/0lavo/crivo/pull/16) não se faz merge: o ADR 0005 e o MENTOR.md dele assentam em medições distorcidas.
- Ctrl+A e copiar ([#6](https://github.com/0lavo/crivo/issues/6)): falta decidir se vão as linhas removidas, os números e os sinais.

## O que já fizemos
- 2026-12-23: MVP, glossário e decisões definidos ([PR #2](https://github.com/0lavo/crivo/pull/2)).
- 2026-12-23: issues da fase 1 criadas e regras do mentor no `/retomar` e no `/fechar` ([PR #14](https://github.com/0lavo/crivo/pull/14)).
- 2026-12-23: protótipo da #3 medido no PC e no portátil; pasta nova pronta para o portátil (`4fb3204` a `e29ffe6`).

## O que mudou no plano
- 2026-12-23: a atualização automática saiu do MVP; fica um aviso com botão, para o ecrã não mudar durante a leitura.
- 2026-12-23: as marcas por ficheiro vêm antes das marcas por bloco.
- 2026-12-23: a escolha da biblioteca voltou a ficar em aberto: a medição estava distorcida (linguagem adivinhada), voltam os alvos originais e o CodeMirror entra na comparação.
