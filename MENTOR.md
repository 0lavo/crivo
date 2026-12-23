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
Fase 1, só planeada: ainda não há código. Os documentos estão na `main`.

## Próximo passo
Protótipo descartável da vista de diffs (issue por criar). Fica pronto: medições no portátil e a decisão de manter ou trocar a biblioteca.

## Caminho
- [ ] Fase 1: rever no Crivo as alterações de uma branch, com plano, ordem e marcas  ← atual
  - Marco: depois das marcas por ficheiro, as issues seguintes são revistas no próprio Crivo
- [ ] Fase 2: comentar para o Claude corrigir, ver por commit e rever um PR do GitHub
- [ ] Fase 3: usar o Claude Code num terminal dentro do Crivo
- [ ] Mais tarde: atualização automática, tarefas, plugins em falta, outros agentes, distribuição

## Bloqueios e dúvidas
- Aprovar as issues da Fase 1.
- Aprovar a regra do `.crivo/revisao.md` no `CLAUDE.md` global.
- Aprovar as mudanças ao `/retomar` e ao `/fechar`.

## O que já fizemos
- 2026-12-23: MVP, glossário e decisões definidos ([PR #2](https://github.com/0lavo/crivo/pull/2)).

## O que mudou no plano
- 2026-12-23: a atualização automática saiu do MVP; fica um aviso com botão, para o ecrã não mudar durante a leitura.
- 2026-12-23: as marcas por ficheiro vêm antes das marcas por bloco.
