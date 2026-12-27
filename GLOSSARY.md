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
A coluna à esquerda com o Claude Code e os Subagentes da sessão. Na interface chama-se "Agents".
_Avoid_: orquestrador, painel

**Plano** (*Plan*):
O pedido e o que foi aprovado fazer, escritos pelo Agente antes de implementar.

**Mapa da diff** (*Diff map*):
A lista, escrita pelo Agente no fim de uma implementação, dos ficheiros alterados pela ordem em que devem ser lidos, cada um com o motivo da alteração.
_Avoid_: ordem de leitura, guia de revisão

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

**Fechar o projeto** (*Close project*):
Voltar ao ecrã inicial sem fechar o Crivo, terminando o que o projeto tinha a correr.
