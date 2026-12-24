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
Fase 1: a app abre um repositório e mostra a branch. A [#4](https://github.com/0lavo/crivo/issues/4) só espera pela medição no portátil. A vista de diffs usará o `@codemirror/merge` ([ADR 0005](docs/adr/0005-vista-de-diffs-com-codemirror-merge.md)).

## Próximo passo
[#5 Listar os ficheiros alterados](https://github.com/0lavo/crivo/issues/5): tudo o que mudou desde o merge-base, incluindo o que está por commitar.

## Caminho
- [ ] Fase 1: rever no Crivo as alterações de uma branch, com plano, ordem e marcas  ← atual
  - Marco: depois das marcas por ficheiro ([#9](https://github.com/0lavo/crivo/issues/9)), as issues seguintes são revistas no próprio Crivo
- [ ] Fase 2: comentar para o Claude corrigir, ver por commit e rever um PR do GitHub
- [ ] Fase 3: usar o Claude Code num terminal dentro do Crivo
- [ ] Mais tarde: atualização automática, tarefas, plugins em falta, outros agentes, distribuição

## Bloqueios e dúvidas
- Ctrl+A e copiar ([#6](https://github.com/0lavo/crivo/issues/6)): falta decidir se vão as linhas removidas (com o CodeMirror, só com código nosso), os números e os sinais.
- Medir a memória da app vazia no portátil (falta para fechar a [#4](https://github.com/0lavo/crivo/issues/4)): copiar a pasta `.crivo/medicao-portatil/` do PC (não vai no Git) e correr lá `powershell -ExecutionPolicy Bypass -File measure-memory.ps1 -Exe .\crivo.exe` três vezes, e escrever o resultado num comentário na [#4](https://github.com/0lavo/crivo/issues/4). No PC: 67–69 MB privados e 318–324 MB de working set. A meta de 300 MB da [#6](https://github.com/0lavo/crivo/issues/6) precisa de dizer qual das duas medidas conta.
- O aspeto decidido no [design.md](docs/design.md) (percurso, fontes, temas) ainda não está em nenhuma issue: decidir antes da [#5](https://github.com/0lavo/crivo/issues/5).

## O que já fizemos
- 2026-12-23: MVP, glossário e decisões definidos ([PR #2](https://github.com/0lavo/crivo/pull/2)).
- 2026-12-23: issues da fase 1 criadas e regras do mentor no `/retomar` e no `/fechar` ([PR #14](https://github.com/0lavo/crivo/pull/14)).
- 2026-12-23: protótipo da #3 medido no PC (`4fb3204`, `8608654`, `66af83d`) e issues #3 a #13 traduzidas para inglês.
- 2026-12-24: #3 fechada: medições no portátil e `@codemirror/merge` escolhido ([PR #16](https://github.com/0lavo/crivo/pull/16)).
- 2026-12-24: primeiro PR da #4: app Tauri vazia, comando de testes e lint e memória medida no PC ([PR #19](https://github.com/0lavo/crivo/pull/19)).
- 2026-12-24: segundo PR da #4: escolher uma pasta, ver a branch e mensagens de erro ([PR #20](https://github.com/0lavo/crivo/pull/20)).
- 2026-12-24: agente verificador no fim de cada issue e TDD obrigatório na lógica nova ([PR #21](https://github.com/0lavo/crivo/pull/21)).
- 2026-12-24: corrigidos, com TDD, os erros que o verificador encontrou na #4. Um caminho muito longo (295 caracteres) continua a mostrar o erro do Git.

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
