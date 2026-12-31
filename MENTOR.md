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
Na main está tudo o que a app faz hoje, até ao [PR #103](https://github.com/0lavo/crivo/pull/103): a vista "Project" com o projeto inteiro, lido do disco ([#97](https://github.com/0lavo/crivo/issues/97)), `Alt+S` para o terminal ([#91](https://github.com/0lavo/crivo/pull/91)), os Vim motions também nas linhas apagadas ([#92](https://github.com/0lavo/crivo/pull/92)) e a correção de segurança de abrir pastas copiadas com o `.git` ([#93](https://github.com/0lavo/crivo/pull/93)). O Crivo está publicado: o [repositório](https://github.com/0lavo/crivo) é público, e a release [`v0.1.1`](https://github.com/0lavo/crivo/releases/tag/v0.1.1) substitui a `v0.1.0`, que tem a falha; a #97 ainda não está em nenhuma release. Da fase 1 faltam as medições no portátil da [#4](https://github.com/0lavo/crivo/issues/4) e da [#6](https://github.com/0lavo/crivo/issues/6), em pausa por decisão minha. O verificador completo não correu desde a `design-3`. Os testes Rust correm com 4 threads e o `npm run check` leva menos de 1 min. A minha cópia instalada ainda é a `v0.1.0`; a `v0.1.1` está em `.crivo/v0.1.1/crivo.exe`.

## Próximo passo
A [#98](https://github.com/0lavo/crivo/issues/98): editar e gravar um ficheiro. À parte, continua por fazer: pôr a `.crivo/v0.1.1/crivo.exe` no lugar da instalada, que tem a falha, e testar o download num Windows limpo (avisos do Windows e WebView2); apagar ou não o `Crivo.zip` da release `v0.1.0`; voltar ou não a escrever nas regras dos verificadores que a app conta como 1 processo, sem o WebView2 nem o `conhost`; correr o verificador completo sobre o que entrou desde a `design-3`, incluindo a #97; decidir o que está por confirmar (`.crivo/progresso.md` e `.crivo/progresso-34-38.md`), os casos raros do PR #86 e o que a review dos PRs #92 e #93 deixou (coluna com tabs, `C` sobre linhas apagadas, dois comandos que dão a mesma pergunta); e rever o Caminho.

## Caminho
- [ ] Fase 1: rever no Crivo as alterações de uma branch, com plano, ordem e marcas  ← atual
  - Marco: depois das marcas por ficheiro ([#9](https://github.com/0lavo/crivo/issues/9)), as issues seguintes são revistas no próprio Crivo
- [ ] Editar ficheiros e seguir o agente ([#96](https://github.com/0lavo/crivo/issues/96)): feita a #97; faltam as #98 a #102
- [ ] Fase 2: comentar para o Claude corrigir (feito: #76 e #77), ver por commit e rever um PR do GitHub
- [ ] Fase 3: usar o Claude Code num terminal dentro do Crivo
- [ ] Mais tarde: pesquisa geral no centro do ecrã (`Ctrl+Space`), atualização automática, tarefas, plugins em falta, outros agentes, instalador e assinatura

## Bloqueios e dúvidas
- A [#4](https://github.com/0lavo/crivo/issues/4) e a [#6](https://github.com/0lavo/crivo/issues/6) esperam pelas medições no portátil. Na primeira tentativa a #4 correu e a #6 não conseguiu ligar à app (causa por provar). O guião está em `.crivo/portatil-2/` no PC (não vai no Git; ver o `LEIA-ME.txt`), e a pasta tem de ser refeita com a app dessa altura. No PC: app vazia 71 a 72 MB privados; 100 ficheiros em 1,2 s e 100 a 102 MB; `mock_runtime.rs` em 19 a 20 ms; lockfile de 30 000 linhas acima de 500 ms no "show" (642 a 751 ms) e no "Whole file" (569 a 622 ms), a exceção do ADR 0005.
- [#10](https://github.com/0lavo/crivo/issues/10): cada verificação de alterações, em 100 ficheiros, demora 416 ms no PC, lança 28 processos e gasta 8,4% de um núcleo, a cada 5 s. Se no portátil passar de 15% de um núcleo ou de 1 s, o intervalo passa de 5 para 10 s.
- [#13](https://github.com/0lavo/crivo/issues/13): três casos raros apontados pelo verificador completo, por decidir (descritos no [PR #33](https://github.com/0lavo/crivo/pull/33)).
- [#72](https://github.com/0lavo/crivo/issues/72): casos raros por decidir (em `.crivo/progresso.md`). O comentário a meio que se perdia ficou corrigido no PR #83.
- O `.zip` da release é feito à mão, e o `THIRD-PARTY-NOTICES.txt` não está no repositório (na `v0.1.1` veio da `v0.1.0`, com as mesmas dependências). Antes da próxima release, falta um script.

## O que já fizemos
- 2026-12-28: "Preview" nos ficheiros Markdown e plano formatado, com o `markdown-it`; nada no ficheiro corre nem é carregado. Push, PR e merge a meu pedido, sem eu ter lido a diff.
- 2026-12-28: branco de luz, Settings novas, escolhas em cápsula, sem som e mais espaço para a leitura; corrigidos o ponto revisto fora da linha e o foco que não se via no botão principal. Push, PR e merge a meu pedido, sem eu ter lido a diff.
- 2026-12-28: comentários em qualquer texto, índice e aspeto do GitHub no markdown, nome da conversa e Vim motions (PR #86); o verificador rápido apanhou, e ficaram corrigidos, rascunhos apagados pelo Esc e um "b" que marcava blocos. Push, PR e merge a meu pedido, sem eu ter lido a diff.
- 2026-12-29: correções do arrasto e da margem, "Preview" nos relatórios e no plano, página do GitHub (PRs #87 a #90) e publicação: repositório público e `v0.1.0`. Merge a meu pedido, sem eu ter lido a diff; o verificador rápido só viu as duas correções.
- 2026-12-29: abrir uma pasta copiada com o `.git` corria programas das definições dela, o que afeta a `v0.1.0` (PR #93). Agora o Crivo pergunta primeiro, não vai buscar nada e não olha para dentro dos submódulos; o verificador rápido precisou de três rondas. No GitHub, secret scanning, push protection e alertas do Dependabot ligados.
- 2026-12-29: `Alt+S` entra e sai do terminal (era o F6), e depois de um comentário o teclado fica no agente, onde outro Enter envia (PR #91).
- 2026-12-29: com os Vim motions, o cursor anda, seleciona e copia também nas linhas apagadas (PR #92).
- 2026-12-29: `v0.1.1` publicada, com os PRs #91 a #93; merge e release a meu pedido.
- 2026-12-29: testes Rust com 4 threads (de 105 para 30 s) e o máximo de 5 processos só para as sondas dos verificadores (PR #95). Merge a meu pedido.
- 2026-12-31: a vista "Project" mostra o projeto inteiro (PR #103); o verificador rápido não deu FAIL. Push e PR a meu pedido.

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
- 2026-12-29: a distribuição num `.zip`, sem instalador nem assinatura, entra no MVP: o repositório vai passar a público com a app para baixar.
- 2026-12-31: editar ficheiros, que a spec #72 deixou de fora, e seguir o agente ao vivo entram (#96) à frente da fase 2.
