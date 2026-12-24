# Design do Crivo

O desenho dos ecrãs. O âmbito está no [mvp.md](mvp.md) e os termos no [glossário](../GLOSSARY.md). Os textos da app são em inglês.

## Decidido

### Lista de ficheiros
- Fica à esquerda, como no VS Code, de cima para baixo pela ordem do Mapa da diff. Clica-se em qualquer um para saltar.
- É uma lista simples, sem árvore de pastas, porque a árvore estragava a ordem. Cada ficheiro mostra o nome e, mais discreto, o caminho da pasta, para distinguir nomes iguais.
- "Plan" é o primeiro item, aberto ao começar a review, e há um atalho para voltar a ele.
- Os ficheiros "off the map" vão para o fim, marcados como tal, para nada ficar escondido. Sem mapa, a ordem é alfabética e a app diz porque não há plano.
- Cada ficheiro mostra se é novo, alterado, apagado ou renomeado.
- O repositório e a branch abertos estão à vista.

### Ficheiro aberto
- Vê-se um de cada vez.
- Por cima da diff, a linha do mapa que explica porque o ficheiro mudou.
- Números de linha antigos e novos, com uma barra verde ou vermelha ao lado, para se ver o que foi adicionado e removido. Há também `+` e `−`, para não depender só da cor.
- Cores de sintaxe, contexto expansível e ficheiro inteiro.
- Lockfiles, binários e ficheiros com mais de 1000 linhas alteradas começam fechados. Os de texto abrem com "show"; um binário diz "binary".
- Ctrl+A seleciona só o ficheiro aberto. O que vai na cópia está por decidir ([#6](https://github.com/0lavo/crivo/issues/6)).

### Marcas de revisto
- Uma por ficheiro e, mais tarde no MVP, uma por bloco, para uma correção não obrigar a reler o ficheiro inteiro.
- Um contador mostra o que falta ("4 of 12").
- Os revistos ficam esbatidos, na mesma posição, para não se perder o sítio.
- Um ficheiro que mudou depois de marcado diz "changed since you reviewed it".

### Alterações, teclado e pesquisa
- Quando há alterações, aparece um aviso com um botão. Nada muda até carregar, para o texto não saltar durante a leitura. Se o ficheiro aberto deixou de ter alterações, a app diz.
- A review faz-se toda pelo teclado. A lista de atalhos vê-se na app e o foco é visível.
- Ctrl+F procura no ficheiro e Ctrl+Shift+F no repositório. Um resultado abre o ficheiro nessa linha, só para leitura.

### Marca
- Sem o logótipo da Anthropic ou do Claude e sem parecer um produto deles ([ADR 0003](adr/0003-so-dependencias-que-permitam-distribuir.md)).

## Aceite por agora

- **Uma coluna**, com as linhas removidas e adicionadas juntas: duas colunas, com a lista ao lado, apertavam o código. Revê-se se não servir.
- **Cada clique abre toda a região escondida**, e não por partes: é um limite do CodeMirror ([ADR 0005](adr/0005-vista-de-diffs-com-codemirror-merge.md)).

## Rejeitado

Como o resto do que fica fora, pode voltar se aparecer uma user story que o justifique.

- **Gestos tipo Tinder ou TikTok** para passar de ficheiro: não é o que quero.
- **Reordenar a lista:** basta poder saltar para qualquer ficheiro.
- **Árvore de pastas:** estragava a ordem.
- **Painel do plano à direita:** o "Plan" já é o primeiro item, e a largura fica para o código. Perde-se a comparação lado a lado do plano com o código.
- **Esconder os revistos:** as marcas bastam.
- **Ctrl+clique para seguir funções:** ajudava muito a ler o código, mas numa app própria exigia servidores de linguagem. Entrou a pesquisa no repositório.
- **Atualização automática do ecrã:** o texto saltava durante a leitura.
