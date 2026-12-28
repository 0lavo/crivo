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
O novo design (#34 a #41), o plano automático ([#42](https://github.com/0lavo/crivo/issues/42)), o que a review deixou por corrigir ([#60](https://github.com/0lavo/crivo/issues/60)) e as melhorias de arquitetura da [#43](https://github.com/0lavo/crivo/issues/43) ([#44](https://github.com/0lavo/crivo/issues/44) a [#49](https://github.com/0lavo/crivo/issues/49)) estão na main. Depois entraram cinco mudanças pedidas por voz, sem issue (PRs [#67](https://github.com/0lavo/crivo/pull/67) a [#71](https://github.com/0lavo/crivo/pull/71)): um só desenho para os botões, algumas regras de interface de desktop, uma zona própria para os relatórios dos agentes, o Claude Code a arrancar em ecrã inteiro (com cliques) e uma janela de Settings. Nessas cinco, a meu pedido, a review foi feita pelo Claude, com o verificador rápido e prova na app; eu não li as diffs, e o verificador completo não correu. A `design-3` é anterior à #44, e a cópia de `%LOCALAPPDATA%\Programs\Crivo\` ainda é a `design-2`. Da fase 1 faltam as medições no portátil da [#4](https://github.com/0lavo/crivo/issues/4) e da [#6](https://github.com/0lavo/crivo/issues/6), em pausa por decisão minha. Entraram também a aba "Code" com a vista do projeto e o comentar linhas para o Claude Code ([#72](https://github.com/0lavo/crivo/issues/72): [#73](https://github.com/0lavo/crivo/issues/73) a [#77](https://github.com/0lavo/crivo/issues/77), PRs [#78](https://github.com/0lavo/crivo/pull/78) a [#82](https://github.com/0lavo/crivo/pull/82)), com o verificador rápido e prova na app; o completo não correu. A [#43](https://github.com/0lavo/crivo/issues/43) está fechada, e entraram quatro casos raros corrigidos: o comentário a meio já não se perde, as teclas não mexem no ficheiro por baixo de uma lista aberta, Esc ou erro já não deixam a sessão em "Working" e o comentário sobre um apagado no fim do ficheiro já não nomeia uma linha que não existe. Entrou depois o "Preview" dos ficheiros Markdown, com o plano formatado, pedido por voz e sem issue: verificador rápido e prova na app; eu não li a diff. Por fim entraram, pedidos por voz e sem issue: o realce num branco de luz, as Settings novas, as escolhas em cápsula, o fim do som e mais espaço para a leitura (nomes que partem nas barras, Diff map de 280 px, cabeçalho do ficheiro mais baixo). Verificador rápido em duas rondas e a app aberta só na vista "Code"; eu vi a cópia mas não li a diff. A cópia para uso diário é a `.crivo/design-6/crivo.exe`; a de `%LOCALAPPDATA%\Programs\Crivo\` continua a ser a `design-2`.

## Próximo passo
Usar a `design-6` nos meus projetos (Hermes incluído) e experimentar o branco, as cápsulas, as Settings com o teclado e no tema claro, o "Preview" do Markdown, a árvore, os comentários, o plano automático numa conversa nova e o piscar na barra quando o Claude Code pede uma permissão com o Crivo em segundo plano. Depois, correr o verificador completo sobre o que entrou desde a `design-3`, decidir o que está por confirmar (`.crivo/progresso.md` e `.crivo/progresso-34-38.md`) e o que fazer à branch `test/preview-checkboxes`, e rever o Caminho.

## Caminho
- [ ] Fase 1: rever no Crivo as alterações de uma branch, com plano, ordem e marcas  ← atual
  - Marco: depois das marcas por ficheiro ([#9](https://github.com/0lavo/crivo/issues/9)), as issues seguintes são revistas no próprio Crivo
- [ ] Fase 2: comentar para o Claude corrigir (feito: #76 e #77), ver por commit e rever um PR do GitHub
- [ ] Fase 3: usar o Claude Code num terminal dentro do Crivo
- [ ] Mais tarde: atualização automática, tarefas, plugins em falta, outros agentes, distribuição

## Bloqueios e dúvidas
- A [#4](https://github.com/0lavo/crivo/issues/4) e a [#6](https://github.com/0lavo/crivo/issues/6) esperam pelas medições no portátil. Na primeira tentativa a #4 correu e a #6 não conseguiu ligar à app (causa por provar). O guião está em `.crivo/portatil-2/` no PC (não vai no Git; ver o `LEIA-ME.txt`), e a pasta tem de ser refeita com a app dessa altura. No PC: app vazia 71 a 72 MB privados; 100 ficheiros em 1,2 s e 100 a 102 MB; `mock_runtime.rs` em 19 a 20 ms; lockfile de 30 000 linhas acima de 500 ms no "show" (642 a 751 ms) e no "Whole file" (569 a 622 ms), a exceção do ADR 0005.
- [#10](https://github.com/0lavo/crivo/issues/10): cada verificação de alterações, em 100 ficheiros, demora 416 ms no PC, lança 28 processos e gasta 8,4% de um núcleo, a cada 5 s. Se no portátil passar de 15% de um núcleo ou de 1 s, o intervalo passa de 5 para 10 s.
- [#13](https://github.com/0lavo/crivo/issues/13): três casos raros apontados pelo verificador completo, por decidir (descritos no [PR #33](https://github.com/0lavo/crivo/pull/33)).
- [#72](https://github.com/0lavo/crivo/issues/72): casos raros por decidir (em `.crivo/progresso.md`). O comentário a meio que se perdia ficou corrigido no PR #83.

## O que já fizemos
- 2026-12-27: #42 provada na app e revista pelo verificador rápido; corrigidos três erros em que um pedido era perdido ou o plano era pedido duas vezes.
- 2026-12-27: #44, um só sítio para o que o Git diz que mudou; a lista e o plano automático passam a concordar, e um plano que não se lê já não é pedido ao Claude.
- 2026-12-27: #34 a #42 e #44 integradas na main (PRs #51 a #59), com a review feita pelo Claude a meu pedido.
- 2026-12-27: #60, corrigido o que a review deixou (pastas que se podem ignorar, "Refresh" só por ignorados, aviso ao fechar, terminal aberto a partir de "Changes", testes Rust um de cada vez).
- 2026-12-27: #45, abrir, atualizar e fechar um projeto saíram da página para `src/reading.ts`, com testes.
- 2026-12-27: #46, escolher, marcar e ignorar passaram para o mesmo módulo.
- 2026-12-27: #47, a sessão do Claude Code num só módulo (`src/claude.ts`); corrigido o reinício durante uma comparação, que deixava a sessão nova em "Working".
- 2026-12-27: #48, a diff responde em linhas; as chaves das marcas ficaram iguais, fixas num teste.
- 2026-12-27: #49, uma sessão de terminal abre-se sem o Tauri, e os testes arrancam-na como a app.
- 2026-12-27: botões, regras de desktop, zona dos relatórios, ecrã inteiro do Claude Code e janela de Settings (PRs #67 a #71), com push, PR e merge a meu pedido.
- 2026-12-28: #73 a #77 na main (PRs #78 a #82): atualizar ao voltar ao código, aba "Code" com o projeto, marcas na árvore e comentários para o Claude Code. Merge a meu pedido.
- 2026-12-28: #43 fechada, quatro casos raros corrigidos e uma cópia nova (`design-4`). Merge a meu pedido, sem eu ter lido a diff.
- 2026-12-28: "Preview" nos ficheiros Markdown e plano formatado, com o `markdown-it`; nada no ficheiro corre nem é carregado. Push, PR e merge a meu pedido, sem eu ter lido a diff.
- 2026-12-28: branco de luz, Settings novas, escolhas em cápsula, sem som e mais espaço para a leitura; corrigidos o ponto revisto fora da linha e o foco que não se via no botão principal. Push, PR e merge a meu pedido, sem eu ter lido a diff.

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
- 2026-12-25: um bloco só está lido com o mesmo conteúdo e as mesmas 3 linhas antes e depois; entre blocos iguais nos dois, a marca pode passar para um não lido (exceção aceite, no [design.md](docs/design.md)).
- 2026-12-25: as medições no portátil ficam em pausa, para mais perto do fim; as metas do ADR 0005 não mudam.
- 2026-12-26: o novo design e o terminal dentro do Crivo (fase 3) passam à frente da fase 2.
- 2026-12-26: antes das decisões, dos PRs e do merge do novo design, uso o Crivo uns dias nos meus outros projetos.
- 2026-12-26: a regra do plano deixa de ir para o `CLAUDE.md` global: é o Crivo que a dá ([ADR 0007](docs/adr/0007-agentes-pelos-hooks.md)).
- 2026-12-27: depois de uma revisão de arquitetura, entram cinco melhorias (#43); só a #44 avança antes do merge da pilha.
