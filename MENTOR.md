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
Fase 1, planeada nas issues #3 a #13. Ainda não há código.

## Próximo passo
[#3 Protótipo descartável da vista de diffs](https://github.com/0lavo/crivo/issues/3). Fica pronto: medições no portátil e a decisão de manter ou trocar a biblioteca.

## Caminho
- [ ] Fase 1: rever no Crivo as alterações de uma branch, com plano, ordem e marcas  ← atual
  - Marco: depois das marcas por ficheiro ([#9](https://github.com/0lavo/crivo/issues/9)), as issues seguintes são revistas no próprio Crivo
- [ ] Fase 2: comentar para o Claude corrigir, ver por commit e rever um PR do GitHub
- [ ] Fase 3: usar o Claude Code num terminal dentro do Crivo
- [ ] Mais tarde: atualização automática, tarefas, plugins em falta, outros agentes, distribuição

## Bloqueios e dúvidas
nenhum

## O que já fizemos
- 2026-12-23: MVP, glossário e decisões definidos ([PR #2](https://github.com/0lavo/crivo/pull/2)).
- 2026-12-23: issues da fase 1 criadas e regras do mentor no `/retomar` e no `/fechar` ([PR #14](https://github.com/0lavo/crivo/pull/14)).

## O que mudou no plano
- 2026-12-23: a atualização automática saiu do MVP; fica um aviso com botão, para o ecrã não mudar durante a leitura.
- 2026-12-23: as marcas por ficheiro vêm antes das marcas por bloco.
