# Os agentes chegam pelos hooks do Claude Code

A lateral mostra o que os *hooks* do Claude Code contam. Cada `claude` arranca com `--settings` a apontar para um ficheiro do Crivo, que acrescenta um hook HTTP a cada evento. O Crivo recebe-os num servidor que só ouve em `127.0.0.1`, numa porta livre.

## Regras

- **Os hooks não decidem nada.** A resposta é sempre um `200` vazio, dado assim que o evento é lido, com um limite de 2 segundos do lado do Claude Code. Se o Crivo fechar, o pedido falha e o `claude` continua.
- **Nada é escrito nas definições** do utilizador nem do repositório. O `--settings` junta-se a elas, e os hooks do utilizador continuam a correr. O ficheiro fica na pasta de dados do Crivo e é apagado no fim da sessão. Se o Crivo for morto à força, o ficheiro fica, com o segredo de um servidor que já não existe.
- **Um segredo novo por sessão** vai no caminho do endereço. Um pedido sem ele leva `404`. Está no ficheiro `--settings`, por isso outro programa do mesmo utilizador pode lê-lo e inventar agentes: só aparece texto na lateral, e não se executa nada.
- **Do que chega, só se guarda o que a lateral mostra**, cortado a 500 caracteres (o relatório a 200 000). O texto de um agente é só texto, nunca HTML.
- **Um subagente sem tipo (`agent_type` vazio) não entra:** são agentes internos.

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
