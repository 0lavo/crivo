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
Fase 1: o marco da [#9](https://github.com/0lavo/crivo/issues/9) foi atingido. O Crivo lista os ficheiros alterados, mostra a diff, o plano e o mapa, fecha os ficheiros ruidosos e guarda as marcas por ficheiro. As próximas issues são revistas no próprio Crivo.

## Próximo passo
[#10 Aviso de alterações e botão de atualizar](https://github.com/0lavo/crivo/issues/10).

## Caminho
- [ ] Fase 1: rever no Crivo as alterações de uma branch, com plano, ordem e marcas  ← atual
  - Marco: depois das marcas por ficheiro ([#9](https://github.com/0lavo/crivo/issues/9)), as issues seguintes são revistas no próprio Crivo
- [ ] Fase 2: comentar para o Claude corrigir, ver por commit e rever um PR do GitHub
- [ ] Fase 3: usar o Claude Code num terminal dentro do Crivo
- [ ] Mais tarde: atualização automática, tarefas, plugins em falta, outros agentes, distribuição

## Bloqueios e dúvidas
- Medir no portátil, para fechar a [#4](https://github.com/0lavo/crivo/issues/4) e a [#6](https://github.com/0lavo/crivo/issues/6): copiar a pasta `.crivo/portatil/` do PC (não vai no Git) e correr lá `powershell -ExecutionPolicy Bypass -File medir.ps1`. Precisa do Git, demora cerca de 3 minutos, sem mexer no rato nem no teclado. Os números ficam em `resultados.txt` e vão num comentário em cada uma das duas issues. No PC: app vazia 71 MB privados; 100 ficheiros em 795 ms e 101 MB; `mock_runtime.rs` em 18 ms; lockfile depois do "show" 712 ms e 441 MB.

## O que já fizemos
- 2026-12-23: MVP, glossário e decisões definidos ([PR #2](https://github.com/0lavo/crivo/pull/2)).
- 2026-12-23: issues da fase 1 criadas e regras do mentor no `/retomar` e no `/fechar` ([PR #14](https://github.com/0lavo/crivo/pull/14)).
- 2026-12-23: protótipo da #3 medido no PC (`4fb3204`, `8608654`, `66af83d`) e issues #3 a #13 traduzidas para inglês.
- 2026-12-24: #3 fechada: medições no portátil e `@codemirror/merge` escolhido ([PR #16](https://github.com/0lavo/crivo/pull/16)).
- 2026-12-24: primeiro PR da #4: app Tauri vazia, comando de testes e lint e memória medida no PC ([PR #19](https://github.com/0lavo/crivo/pull/19)).
- 2026-12-24: segundo PR da #4: escolher uma pasta, ver a branch e mensagens de erro ([PR #20](https://github.com/0lavo/crivo/pull/20)).
- 2026-12-24: agente verificador no fim de cada issue e TDD obrigatório na lógica nova ([PR #21](https://github.com/0lavo/crivo/pull/21)).
- 2026-12-24: corrigidos, com TDD, os erros que o verificador encontrou na #4. Um caminho muito longo (295 caracteres) continua a mostrar o erro do Git.
- 2026-12-24: o verificador antigo passa a dois, um rápido no fim de cada issue e um completo quando eu pedir ([PR #24](https://github.com/0lavo/crivo/pull/24)).
- 2026-12-24: #5, a lista dos ficheiros alterados ([PR #25](https://github.com/0lavo/crivo/pull/25)).
- 2026-12-24: #6, a diff do ficheiro ([PR #26](https://github.com/0lavo/crivo/pull/26)). A issue fica aberta até à medição no portátil.
- 2026-12-24: #7, o plano e o mapa da diff ([PR #27](https://github.com/0lavo/crivo/pull/27)).
- 2026-12-24: #8, os ficheiros ruidosos começam fechados ([PR #28](https://github.com/0lavo/crivo/pull/28)).
- 2026-12-24: #9, as marcas por ficheiro ([PR #29](https://github.com/0lavo/crivo/pull/29)).

## O que mudou no plano
- 2026-12-23: a atualização automática saiu do MVP; fica um aviso com botão, para o ecrã não mudar durante a leitura.
- 2026-12-23: as marcas por ficheiro vêm antes das marcas por bloco.
- 2026-12-23: interface, código e GitHub em inglês; a documentação interna fica em português.
- 2026-12-23: Ctrl+A seleciona só o ficheiro aberto, e a regra das licenças passa a valer só para o que é distribuído.
- 2026-12-24: a biblioteca passa do `@git-diff-view/svelte` para o `@codemirror/merge`: a primeira medição estava distorcida (linguagem adivinhada) e, com as metas originais, o `git-diff-view` falha.
- 2026-12-24: mantêm-se as metas originais da #3, com o `mock_runtime.rs` como exceção; bloquear a app é uma paragem acima de 500 ms.
- 2026-12-24: a #4 passa a dois PRs, para rever e medir a app vazia antes de abrir repositórios.
- 2026-12-24: no Rust, passo a só rever; o código é todo escrito pelo Claude.
- 2026-12-24: o [ADR 0003](docs/adr/0003-so-dependencias-que-permitam-distribuir.md) passa a aceitar MPL-2.0 e Unicode-3.0 no que vai dentro da app, porque nenhuma impõe a licença ao Crivo.
- 2026-12-24: o aspeto do [design.md](docs/design.md) entra por partes: a lista na #5, o ficheiro aberto na #6, os motivos e a linha na #7, os pontos e o contador na #9. O tema segue o Windows desde a #5; mudá-lo na app fica para depois da #9.
- 2026-12-24: na #6, copiar leva só o texto do ficheiro novo, e os 300 MB contam a memória privada, com os processos do WebView2; o working set regista-se, mas não conta.
- 2026-12-24: um lockfile com 30 000 linhas mudadas passa os 500 ms depois do "show" e em "Whole file". Fica como exceção no [ADR 0005](docs/adr/0005-vista-de-diffs-com-codemirror-merge.md) e a meta não muda.
