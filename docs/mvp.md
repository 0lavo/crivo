# MVP do Crivo

Os termos estão no [glossário](../GLOSSARY.md) e as decisões de tecnologia em [docs/adr](adr/).

## O problema

Rever o código que o Claude escreve no `/diff` ou no VS Code é apertado e desorganizado, e perco-me sem saber por onde começar nem porque cada ficheiro mudou.

O MVP é a Fase 1.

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
- A regra no `CLAUDE.md` do Crivo para o Agente escrever o Plano e o Mapa da diff em `.crivo/revisao.md`: um por repositório, com o nome da branch no topo. Fica fora do Git por um `.crivo/.gitignore` próprio, sem tocar no `.gitignore` do projeto. O Plano é escrito na aprovação e o mapa no fim. A regra passa para o `CLAUDE.md` global quando provar que ajuda.

## Fica fora

Atualização automática, ir para a definição, reordenar a lista, duas colunas, painel do plano, esconder os revistos, marcar linhas, detetar código movido, ignorar espaços, ver um commit isolado, escolher a branch base, sincronizar marcas entre computadores, outros agentes e instalador.

## Fora do projeto

Vários agentes em paralelo, telemóvel, acesso remoto e worktrees.

**"Fica fora" e "Fora do projeto" não são regras:** é o que fica de fora por agora. Se aparecer uma user story que uma dessas funcionalidades resolva, pode entrar no Crivo.

## Fases seguintes

- **Fase 2:** comentários para o Agente corrigir, depois alterações por commit, depois rever um PR do GitHub.
- **Fase 3:** terminal com o Claude Code.
- **Mais tarde:** atualização automática, gestão de tarefas, plugins em falta, outros agentes e distribuição.

## Riscos

1. **Vista de diffs:** o [`@git-diff-view/svelte`](https://github.com/MrWangJustToDo/git-diff-view) (MIT, Svelte 5) tem, pela leitura do código da versão 0.1.8, uma coluna, os dois números de linha, `+` e `−`, cores de sintaxe, contexto expansível e espaço para conteúdo próprio por linha. Os blocos e as marcas são feitos por nós. Está numa versão inicial, depende de um só autor e desenha todas as linhas de uma vez. Confirmado com um protótipo: ver o [ADR 0005](adr/0005-vista-de-diffs-com-git-diff-view.md).
2. **Tamanho:** Rust e Svelte novos ao mesmo tempo. Ordem: diff e lista; plano e mapa; marcas por ficheiro; aviso, teclado e pesquisa; marcas por bloco.
3. **Depende do Agente:** se saltar a regra, não há Plano nem Mapa da diff; e quem escreveu o código escolhe por onde se revê.
4. **Compilar no portátil de 8 GB:** só afeta o desenvolvimento, não quem usa o Crivo. É quase certo que não se desenvolve no portátil.
5. **Sem exemplos reais:** nenhuma diff real foi analisada, por isso os limites de tamanho são estimativas.
6. **Commits diretos na branch principal** podem não aparecer: sem `origin/HEAD`, só se vê o que está por commitar.

## Como sabemos que resultou

Usar o Crivo nas primeiras 5 reviews depois de pronto, e:

- acabá-las sem precisar do `/diff` nem do VS Code para ver as alterações;
- saber o que falta ver e porque cada ficheiro mudou;
- a app não se arrastar no portátil.
