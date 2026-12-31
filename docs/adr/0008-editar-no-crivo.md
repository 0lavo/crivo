# Editar ficheiros no Crivo

O Crivo passa a deixar editar texto e criar, mudar o nome, mover e apagar ficheiros e pastas, para corrigir coisas pequenas a meio da review sem abrir outro editor. A spec [#72](https://github.com/0lavo/crivo/issues/72) tinha-o deixado de fora. Continua a não ser um IDE de escrita: sem autocompletar, ir para a definição ou gravação automática.

## Regras

- Grava-se só com Ctrl+S. Se o ficheiro mudou no disco desde que foi aberto, não grava sem perguntar: o Agente pode estar a escrever no mesmo ficheiro.
- Só se edita texto UTF-8 válido, e o CRLF e o BOM ficam como estavam. O resto só se lê, porque gravar estragava-o.
- Apagar manda para a Reciclagem. Sem Reciclagem (por exemplo, numa pasta de rede), não apaga.
- Nada é escrito fora do repositório nem dentro do `.git`, e criar ou mudar o nome nunca escreve por cima de outro.
- Cada ficheiro abre para ler, e "Edit" passa a escrever, numa vista sem diff: os blocos da vista de diffs vêm do Git e não se recalculam enquanto se escreve ([ADR 0005](0005-vista-de-diffs-com-codemirror-merge.md)).

## Consequências

- As edições do utilizador aparecem na diff junto das do Agente. Feitas durante um pedido, o Plano automático conta-as como do pedido ([ADR 0007](0007-agentes-pelos-hooks.md)).
- Na vista de edição, as teclas escrevem: os atalhos de review e os Vim motions não se aplicam lá.
