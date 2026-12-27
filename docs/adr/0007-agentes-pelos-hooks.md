# Os agentes chegam pelos hooks do Claude Code

A lateral mostra o que os *hooks* do Claude Code contam. Cada `claude` arranca com `--settings` a apontar para um ficheiro do Crivo, que acrescenta um hook HTTP a cada evento. O Crivo recebe-os num servidor que só ouve em `127.0.0.1`, numa porta livre.

## Regras

- **Os hooks só podem pedir o plano, uma vez, e nada mais** (ver abaixo). Todas as outras respostas são um `200` vazio, dado assim que o evento é lido, com um limite de 2 segundos do lado do Claude Code. Se o Crivo fechar, o pedido falha e o `claude` continua.
- **Nada é escrito nas definições** do utilizador nem do repositório. O `--settings` junta-se a elas, e os hooks do utilizador continuam a correr. O ficheiro fica na pasta de dados do Crivo e é apagado no fim da sessão. Se o Crivo for morto à força, o ficheiro fica, com o segredo de um servidor que já não existe.
- **Um segredo novo por sessão** vai no caminho do endereço. Um pedido sem ele leva `404`. Está no ficheiro `--settings`, por isso outro programa do mesmo utilizador pode lê-lo e inventar agentes: só aparece texto na lateral, e não se executa nada.
- **Do que chega, só se guarda o que a lateral mostra**, cortado a 500 caracteres (o relatório a 200 000). O texto de um agente é só texto, nunca HTML.
- **Um subagente sem tipo (`agent_type` vazio) não entra:** são agentes internos.

## O pedido do plano

Com "Automatic plan" (ligado por defeito), o Claude principal arranca com a regra do `.crivo/revisao.md` acrescentada ao system prompt (`--append-system-prompt-file`), e o Crivo faz esperar dois hooks:

- No `UserPromptSubmit`, a interface guarda a versão de cada ficheiro alterado e o último commit de cada branch.
- No `Stop`, compara. Só contam os ficheiros que o pedido mudou: não os que já estavam assim, os ignorados no Crivo, a pasta `.crivo/` nem, numa branch que já existia, o que ela já tinha commitado. Se o plano faltar, for de outra branch, tiver outro formato ou não nomear algum, a resposta é `{"decision":"block"}` com o que falta e a regra. Se o plano existir e não se conseguir ler, não pede nada: o Claude pode não conseguir resolver a causa, e a app já avisa.

**Porquê:** a regra só no `CLAUDE.md` do Crivo deixava os outros projetos sem plano, ordem nem motivos, e um Agente pode saltá-la. Assim é igual para quem baixar a app, sem nada para instalar.

**O Claude nunca fica preso:**

- Pede uma vez por pedido. Na paragem seguinte a resposta é vazia, mesmo que o plano continue errado. Não se usa o `stop_hook_active` para isto: um hook `Stop` da própria pessoa também o liga, e o Crivo nunca chegaria a pedir.
- A continuação depois do pedido não dispara outro `UserPromptSubmit` (verificado na versão 2.1.358).
- O Crivo espera 8 s pela interface e o Claude Code 10 s pelo Crivo. Com o Crivo fechado, a ligação falha e o `claude` continua. Um Crivo bloqueado custa até 10 s no início e no fim de cada pedido.
- Uma mensagem escrita enquanto o Claude trabalha dispara outro `UserPromptSubmit` (visto na versão 2.1.358). É o mesmo pedido até ao `Stop`: a primeira fotografia mantém-se. Também durante a correção que o Crivo pediu, e por isso não se volta a pedir; o que essa mensagem mandar editar não é verificado.
- Com subagentes ainda a trabalhar, espera pelo fim. Um pedido interrompido (Esc) ou cortado por um erro da API é esquecido.

**Limites:**

- **Conversa retomada:** o Claude Code grava o system prompt no primeiro pedido e reutiliza-o. Uma conversa começada sem a regra não a recebe ao ser retomada (verificado), e por isso o pedido do fim leva-a. O contrário também: uma conversa começada no Crivo mantém a regra fora dele ou com a opção desligada.
- Contam como do pedido as edições feitas por outros durante ele (a pessoa, um agente do "New") e o que um `git pull` ou um merge de outra branch que não a principal trouxer.
- Se o projeto não tiver `main`, `master` nem `origin/HEAD`, ou a pasta deixar de ser um repositório Git, não se pede nada.
- Sem `origin/HEAD`, um commit feito na própria `main` durante o pedido não se vê, como na vista das diffs.
- Uma branch criada durante o pedido a partir de outra que não a `main` (ou `detached` nela) conta o que essa outra já tinha, mesmo sem edições.
- O texto do pedido aparece no terminal, como qualquer resposta de um hook `Stop`.

## Porque não se leem as transcrições

O Claude Code guarda cada sessão num ficheiro em `~/.claude/projects/`. Lê-lo daria mais, mas o formato não está documentado, muda entre versões sem aviso, e o ficheiro tem toda a conversa, incluindo o conteúdo de ficheiros lidos. Os hooks estão documentados e dizem o que aconteceu no momento em que acontece.

## O que se perde

- O texto que um subagente escreve entre ferramentas e o que ele pensa: só se veem os passos e o relatório.
- O que aconteceu antes de o `claude` arrancar dentro do Crivo, e tudo quando a app fecha.
- Um agente que acabe sem avisar só se dá por terminado no `Stop` seguinte, que diz quais ainda correm em fundo.
- O pedido de permissão não diz a que chamada pertence, e recusá-lo não tem evento próprio (visto na versão 2.1.358). A pergunta casa-se com a resposta pela ferramenta e pelo que pede; recusada, sai com o `Interrupt` ou com o fim do subagente.
- Se uma versão do Claude Code mudar os hooks, a lateral fica incompleta; o terminal e as diffs continuam.

## Dependências

`serde_json` 1 (ler os eventos) e `getrandom` 0.3 (o segredo), ambas MIT ou Apache-2.0 e já presentes no `Cargo.lock`. O servidor HTTP é da biblioteca padrão: só recebe um `POST` com `Content-Length`.

## Alternativas rejeitadas

- **Hooks do tipo comando:** obrigavam a lançar um programa por evento, com o atraso que isso traz no Windows.
- **Escrever os hooks em `~/.claude/settings.json`:** mexia na configuração do utilizador e afetava as sessões fora do Crivo.
- **A regra no `CLAUDE.md` global:** cada pessoa teria de a copiar para lá, valia também fora do Crivo e ficava desatualizada quando o formato mudasse.
- **Um plugin do Claude Code:** é uma coisa para instalar e atualizar à parte da app.
- **Um botão "pedir o plano":** dependia de me lembrar de carregar nele, e escreveria no terminal no meu lugar.
- **`--system-prompt-snapshot off`**, para as conversas retomadas receberem a regra: mudava o custo e a cache da sessão da pessoa.
