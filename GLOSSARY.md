# Crivo

Ler e perceber, numa app desktop, as diffs do código que um agente escreve.

## Language

**Agente**:
A IA que implementa o código e escreve o Plano e o Mapa da diff. O Claude Code é o primeiro suportado, mas não o único possível.

**Plano**:
O pedido e o que foi aprovado fazer, escritos pelo Agente antes de implementar.

**Mapa da diff**:
A lista, escrita pelo Agente no fim de uma implementação, dos ficheiros alterados pela ordem em que devem ser lidos, cada um com o motivo da alteração.
_Avoid_: ordem de leitura, guia de revisão

**Fora do mapa**:
Um ficheiro alterado que o Mapa da diff não menciona.

**Bloco**:
Um troço contínuo de linhas alteradas num ficheiro, mostrado com o código à volta.
_Avoid_: hunk

**Revisto**:
Um bloco que o utilizador marcou como lido; deixa de o estar se o seu conteúdo mudar. Um ficheiro está revisto quando todos os seus blocos o estão.
_Avoid_: visto, aprovado
