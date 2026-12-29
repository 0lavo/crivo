# MVP do Crivo

Os termos estão no [glossário](../GLOSSARY.md), as decisões de tecnologia em [docs/adr](adr/) e o desenho dos ecrãs no [design.md](design.md).

## O problema

Rever o código que o Claude escreve no `/diff` ou no VS Code é apertado e desorganizado, e perco-me sem saber por onde começar nem porque cada ficheiro mudou.

- O que procuro é um lugar limpo para ver as diffs. O `/diff` é muito apertado e pouco organizado. No VS Code não consegui, porque o GitLens mudava os atalhos.
- Acontecia-me muito não saber por que ficheiro começar e não perceber porque é que uma alteração estava ali.
- Perder-me a seguir funções entre ficheiros não me acontecia, mas é um problema que não quero ter.
- Uma diff difícil de ler e a falta de contexto também me incomodam.
- Ter de fazer push só para rever é mau.

## Objetivo

O Crivo é a IDE para quem já não escreve código à mão: pede-se a um agente e lê-se o que ele fez. O agente corre num terminal à esquerda, as alterações aparecem à direita e uma lateral mostra os agentes.

## Foco

Vi o T3 Code, que já faz grande parte da visão completa. Continuo com o Crivo, focado em ler e perceber a diff, sem competir com ele no resto. Uso dois computadores com Windows.

O MVP é a Fase 1 (ler as alterações). A Fase 3 (o agente dentro do Crivo) passa à frente da Fase 2, porque pedir e ler no mesmo sítio é o que faz do Crivo a IDE de quem não escreve código.

## Entra

- Abrir um repositório local e ver, numa só vista, o que a branch mudou desde que saiu da branch principal (o *merge-base*), incluindo o que está por commitar. A branch principal é a que o `origin/HEAD` indica; se não existir, `main` e depois `master`.
- "Plano" como primeiro item, com um atalho para voltar a ele.
- Ficheiros pela ordem do Mapa da diff, cada um com a linha que explica porque mudou. Os "fora do mapa" vão para o fim; sem mapa, ordem alfabética.
- Um ficheiro de cada vez, numa coluna, com cores de sintaxe, números de linha antigos e novos, barra verde ou vermelha, `+` ou `−`, contexto expansível e ficheiro inteiro.
- Marcas de revisto, primeiro por ficheiro e depois por bloco, que caem se o conteúdo mudar e se mantêm ao fechar.
- Ctrl+A seleciona só o ficheiro aberto, inteiro, e mais nada da app; ao copiar, vem só o ficheiro.
- Revisão pelo teclado, avançando para o próximo ficheiro por ver.
- Aviso de que houve alterações, com um botão para atualizar. Até carregar, nada muda no ecrã, nem ao mudar de ficheiro. Ao atualizar, mantêm-se o ficheiro aberto e a posição; se o ficheiro deixou de ter alterações, a app diz.
- Ctrl+F no ficheiro e Ctrl+Shift+F no repositório.
- Lockfiles, binários e ficheiros com mais de 1000 linhas alteradas começam fechados.
- Tema claro e escuro.
- Distribuição num `.zip` com o `crivo.exe`, sem instalador e sem assinatura, com os avisos de licença, numa release do GitHub.
- O Plano e o Mapa da diff em `.crivo/revisao.md`, em qualquer projeto: um por repositório, com o nome da branch no topo. Fica fora do Git por um `.crivo/.gitignore` próprio, sem tocar no `.gitignore` do projeto. O Plano é escrito na aprovação e o mapa no fim.
- "Plano automático", ligado por defeito: o Crivo dá a regra ao Claude principal ao abrir, só nessa sessão, e, se um pedido mudar ficheiros e acabar sem o plano em ordem, pede-o uma vez. Não há nada para instalar nem para escrever no `CLAUDE.md` ([ADR 0007](adr/0007-agentes-pelos-hooks.md)). Decisão minha, a 2026-12-26: a solução é igual para mim e para quem baixar a app.

## Entra também, com o agente dentro da app

- Um terminal verdadeiro com o Claude Code na pasta aberta: um projeto de cada vez. "Agent / Both / Code" e uma divisão que se arrasta.
- "New": abrir à mão mais terminais (PowerShell) e mais agentes instalados (Claude Code, Codex) na mesma pasta. Até aqui era uma sessão de cada vez. Continua fora orquestrá-los.
- Uma lateral com o Claude Code principal, os subagentes que ele lança e os terminais do "New": quem trabalha, quem precisa de mim e o relatório de cada subagente. O estado só existe para o Claude principal; dos outros sabe-se se estão abertos. Ver não é orquestrar: o Crivo não manda em nenhum.
- "Ignore": tirar da lista, só no Crivo, ficheiros e pastas que o Git ainda não segue.
- "Close project": voltar ao ecrã inicial sem fechar o Crivo.
- Um ecrã inicial com os projetos recentes e a escolha do tema (System, Dark, Light).
- O Crivo continua útil sem o Claude Code instalado: diz isso na zona do agente e as alterações funcionam na mesma.

## Fica fora

Atualização automática, ir para a definição, reordenar a lista, duas colunas, painel do plano, esconder os revistos, marcar linhas, detetar código movido, ignorar espaços, ver um commit isolado, escolher a branch base, sincronizar marcas entre computadores, o estado de outros agentes e instalador.

## Fora do projeto

Orquestrar agentes (o Crivo distribuir tarefas ou juntar resultados), telemóvel, acesso remoto e worktrees.

Os motivos do que foi rejeitado nos ecrãs estão no [design.md](design.md).

**"Fica fora" e "Fora do projeto" não são regras:** é o que fica de fora por agora. Se aparecer uma user story que uma dessas funcionalidades resolva, pode entrar no Crivo.

## Fases seguintes

- **Fase 3 (agora, antes da 2):** o terminal com o Claude Code e a lateral dos agentes.
- **Fase 2:** comentários para o Agente corrigir, depois alterações por commit, depois rever um PR do GitHub.
- **Mais tarde:** atualização automática, gestão de tarefas, plugins em falta, e estado dos outros agentes.

## Riscos

1. **Vista de diffs:** o [`@codemirror/merge`](https://github.com/codemirror/merge) (MIT) mostrou num protótipo uma coluna, os dois números de linha, `+` e `−`, cores de sintaxe, ficheiro inteiro e um botão por bloco. Os blocos vêm do Git e as marcas são feitas por nós. Depende de dois pormenores internos da versão 6.13.0: ver o [ADR 0005](adr/0005-vista-de-diffs-com-codemirror-merge.md).
2. **Tamanho:** Rust e Svelte novos ao mesmo tempo. Ordem: diff e lista; plano e mapa; marcas por ficheiro; aviso, teclado e pesquisa; marcas por bloco.
3. **Depende do Agente:** se saltar a regra e também o pedido do fim, não há Plano nem Mapa da diff; e quem escreveu o código escolhe por onde se revê.
4. **Compilar no portátil de 8 GB:** só afeta o desenvolvimento, não quem usa o Crivo. É quase certo que não se desenvolve no portátil.
5. **Sem reviews reais analisadas:** o desempenho foi medido com diffs reais ([ADR 0005](adr/0005-vista-de-diffs-com-codemirror-merge.md)), mas nenhuma review minha foi analisada. O limite de 1000 linhas para um ficheiro começar fechado continua a ser uma estimativa.
6. **Commits diretos na branch principal** podem não aparecer: sem `origin/HEAD`, só se vê o que está por commitar.

## Como sabemos que resultou

Usar o Crivo nas primeiras 5 reviews depois de pronto, e:

- acabá-las sem precisar do `/diff` nem do VS Code para ver as alterações;
- saber o que falta ver e porque cada ficheiro mudou;
- a app não se arrastar no portátil.

Não faço reviews só para dar feedback: vou-o dando com as reviews que forem surgindo, no Crivo, no `/diff` ou no VS Code.
