# Crivo

Ler e perceber, numa app desktop, as diffs do código que um agente escreve.

Entre parênteses, o termo em inglês usado na interface, no código e no GitHub.

## Language

**Agente** (*Agent*):
A IA que implementa o código e escreve o Plano e o Mapa da diff. O Claude Code é o primeiro suportado, mas não o único possível.

**Subagente** (*Subagent*):
Um agente que o Agente lança para uma tarefa. No Crivo só se lê: não tem terminal nem se lhe escreve.
_Avoid_: sub-agente, agente filho

**Relatório** (*Report*):
O texto final que um Subagente entrega, mostrado tal como veio.
_Avoid_: resultado, veredito

**Lateral dos agentes** (*Agents sidebar*):
A coluna à esquerda com o Claude principal, os seus Subagentes e os Terminais do "New". Na interface chama-se "Agents".
_Avoid_: orquestrador, painel

**Claude principal** (*main Claude Code*):
O Claude Code que o Crivo abre com o projeto. É o único que diz o que está a fazer e que mostra Subagentes.

**Terminal** (*Terminal*):
Uma linha de comandos que o utilizador abre pelo "New" na pasta do projeto, com um PowerShell ou com um Agente. Na lateral está aberto ou fechado (*Open*, *Closed*).
_Avoid_: separador, sessão

**New** (*New*):
O botão da lateral que abre um Terminal. O nome é o da interface.

**Plano** (*Plan*):
O pedido e o que foi aprovado fazer, escritos pelo Agente antes de implementar.

**Mapa da diff** (*Diff map*):
A lista, escrita pelo Agente no fim de uma implementação, dos ficheiros alterados pela ordem em que devem ser lidos, cada um com o motivo da alteração.
_Avoid_: ordem de leitura, guia de revisão

**Plano automático** (*Automatic plan*):
A definição com que o Crivo dá ao Claude principal a regra do Plano e do Mapa da diff e, se um pedido que mudou ficheiros acabar sem eles, os pede uma vez.
_Avoid_: modo plano (é outra coisa no Claude Code)

**Fora do mapa** (*Off the map*):
Um ficheiro alterado que o Mapa da diff não menciona.

**Bloco** (*Block*):
Um troço contínuo de linhas alteradas num ficheiro, mostrado com o código à volta.
_Avoid_: hunk

**Revisto** (*Reviewed*):
Um bloco que o utilizador marcou como lido; deixa de o estar se mudar o seu conteúdo ou alguma das 3 linhas antes ou depois dele no ficheiro antigo. Um ficheiro está revisto quando todos os seus blocos o estão.
_Avoid_: visto, aprovado

**Ignorado** (*Ignored*):
Um ficheiro que o Git ainda não segue e que o utilizador tirou da lista, só no Crivo. Não conta para a review nem fica revisto.
_Avoid_: excluído, escondido

**Vista do projeto** (*Project*):
A árvore com todas as pastas e ficheiros que estão na pasta do repositório, menos o `.git`. É onde se criam, mudam o nome, movem e apagam.
_Avoid_: Files (é o título da lista quando não há Mapa da diff), explorador

**Excluído pelo Git** (*Gitignored*):
Um ficheiro ou pasta que o `.gitignore` deixa de fora. Aparece a cinzento na Vista do projeto e não entra na review. Não é o mesmo que Ignorado.
_Avoid_: ignorado (é o que se tira da lista no Crivo)

**Seguir** (*Follow*):
Ligado pelo utilizador, o Crivo abre cada ficheiro que o Claude principal ou um Subagente acaba de editar e mostra o que mudou.
_Avoid_: ao vivo, modo automático

**Comentário** (*Comment*):
O que o utilizador escreve sobre umas linhas de código para pedir uma mudança ao Claude principal. Fica na caixa do Claude Code até o utilizador o enviar; o Crivo não o guarda.
_Avoid_: nota, anotação

**Pré-visualização** (*Preview*):
Um ficheiro Markdown mostrado formatado, em vez do texto escrito. Só se lê: não se marca como revisto nem se comenta.
_Avoid_: vista renderizada, modo de leitura

**Fechar o projeto** (*Close project*):
Voltar ao ecrã inicial sem fechar o Crivo, terminando o que o projeto tinha a correr.
