# Seguir o Agente pelos hooks

Para se ver o Agente a trabalhar, o "Follow" usa os hooks que o Crivo já recebe ([ADR 0007](0007-agentes-pelos-hooks.md)): quando um `Edit` ou `Write` acaba, o Crivo lê esse ficheiro e mostra as linhas que mudaram. Vem desligado, e é a única exceção à regra de que o código só muda no ecrã quando se carrega em "Refresh". Para quando o utilizador mexe no código, e nunca substitui texto por gravar.

## Limites

- Vê-se cada edição depois de feita, não letra a letra.
- O que mudar por um comando (Bash ou PowerShell) não é seguido: aparece no "Refresh" do fim do pedido.
- Só o Claude principal e os seus Subagentes. Os agentes do "New" não têm hooks.

## Alternativas rejeitadas

- **Falar com o Claude pelo Agent SDK ou pelo ACP, como o Zed:** dá mais detalhe, mas troca o terminal verdadeiro por uma interface feita pelo Crivo ([ADR 0006](0006-terminal-com-xterm-e-pty.md)).
- **Vigiar o disco:** apanha também os comandos, mas não diz quem mudou nem separa o Agente de uma compilação.
