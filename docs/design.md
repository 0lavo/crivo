# Design do Crivo

O desenho dos ecrãs. O âmbito está no [mvp.md](mvp.md) e os termos no [glossário](../GLOSSARY.md). Os textos da app são em inglês.

## Decidido

### Lista de ficheiros
- Fica à esquerda, como no VS Code, de cima para baixo pela ordem do Mapa da diff. Clica-se em qualquer um para saltar.
- É uma lista simples, sem árvore de pastas, porque a árvore estragava a ordem. Cada ficheiro mostra o nome e, mais discreto, o caminho da pasta, para distinguir nomes iguais.
- "Plan" é o primeiro item, aberto ao começar a review, e há um atalho para voltar a ele.
- Os ficheiros "off the map" vão para o fim, marcados como tal, para nada ficar escondido. Sem mapa, a ordem é alfabética e a app diz porque não há plano.
- Cada ficheiro mostra se é novo, apagado ou renomeado. Sem indicação, foi alterado; o cabeçalho do ficheiro diz sempre o estado.
- No topo: o nome do repositório, a branch em destaque e "compared with <branch principal>", por exemplo "compared with origin/main". O caminho completo fica mais discreto.

### Ficheiro aberto
- Vê-se um de cada vez.
- Por cima da diff, a linha do mapa que explica porque o ficheiro mudou.
- Números de linha antigos e novos, com uma barra verde ou vermelha ao lado, para se ver o que foi adicionado e removido. Há também `+` e `−`, para não depender só da cor.
- As duas colunas de números têm sempre a mesma largura, mesmo quando uma está vazia (ficheiro novo ou apagado): a do maior número de linha das duas versões, com um mínimo de 4 algarismos. O código começa sempre no mesmo sítio.
- Cores de sintaxe, contexto expansível e ficheiro inteiro.
- Lockfiles, binários e ficheiros com mais de 1000 linhas alteradas começam fechados. Os de texto abrem com "show"; um binário diz "binary".
- Ctrl+A seleciona só o ficheiro aberto e destaca só o que vai ser copiado: as linhas removidas não ficam destacadas. Ao copiar vem só o texto do ficheiro novo, sem linhas removidas, números nem sinais; num ficheiro apagado não há nada para copiar ([#6](https://github.com/0lavo/crivo/issues/6)).

### Marcas de revisto
- Uma por bloco, para uma correção não obrigar a reler o ficheiro inteiro ([#13](https://github.com/0lavo/crivo/issues/13)). Um ficheiro com blocos está revisto quando todos estão. Um sem blocos (binário, só mudança de nome) marca-se inteiro, pelo conteúdo.
- A marca de um bloco guarda o seu conteúdo e o que o rodeia (as 3 linhas antes e as 3 depois no ficheiro antigo), não o número da linha. Só o bloco que mudou perde a marca: mexer num vizinho não muda o ficheiro antigo. O que vem da main fora dos blocos não a faz cair (substitui, para estes ficheiros, a regra da [#9](https://github.com/0lavo/crivo/issues/9)).
- Um bloco que era o único com aquele conteúdo quando foi marcado, e continua a ser, reconhece-se só pelo conteúdo: o que a main muda ao pé dele não conta. Um que a marca já tenha visto com uma cópia não volta a reconhecer-se só pelo conteúdo, até o marcar de novo.
- Cada vez que a app lê o repositório, a marca passa a valer só para o que reconhece nesse momento. Um bloco que ficou em dúvida não volta a ser dado por lido por, mais tarde, ficar sozinho ou voltar a haver tantos como antes. Um bloco que desaparece do ficheiro e volta continua lido, se entretanto não marcar nem desmarcar outro bloco do ficheiro; um de vários com o mesmo à volta, que não tinham sido todos lidos, não.
- Blocos iguais distinguem-se pelo que os rodeia. Se até isso for igual, vale a ordem enquanto forem tantos como antes; com menos, só continuam marcados se todos tinham sido lidos; com mais, ficam todos por ler. Na dúvida, o bloco fica por ler.
- O que ainda não se distingue: entre blocos com o mesmo conteúdo e o mesmo à volta, um que sai e outro que entra (sendo tantos como antes, vale a ordem); e um bloco único que sai e reaparece igual noutro sítio. Só acontece quando a app não viu o que saiu e o que entrou ao mesmo tempo depois da marca, e aí a marca pode ir para um que não foi lido.
- "Mark file reviewed" marca e desmarca todos os blocos. Uma marca por ficheiro já guardada, e ainda válida, passa a marcar todos.
- Um contador mostra o que falta ("4 of 12").
- Os revistos ficam esbatidos, na mesma posição, para não se perder o sítio.
- Um ficheiro que mudou depois de marcado diz "changed since you reviewed it".

### Alterações, teclado e pesquisa
- Quando há alterações, aparece um aviso com o botão "Refresh" no canto superior direito, por cima do topo, sem empurrar o texto. Nada muda até carregar, para o texto não saltar durante a leitura.
- A app verifica a cada 5 segundos, só a ler, e pára com a janela minimizada. Contam os commits, os ficheiros novos, novas edições a um ficheiro já alterado, a troca de branch, a mudança do merge-base e o `.crivo/revisao.md`.
- Ao atualizar, mantêm-se o ficheiro aberto, a vista (inteiro ou dobrado) e a linha do ficheiro novo que estava no topo, mesmo que tenham entrado linhas acima; se foi apagada, a mais próxima. Se o ficheiro aberto deixou de ter alterações, a app diz. Se a atualização falhar, fica o ecrã anterior e o aviso mostra o erro.
- A review faz-se toda pelo teclado. A lista de atalhos vê-se na app ("?" ou o botão "Shortcuts", no topo) e o foco é visível: o código em foco tem uma moldura.
- J e K: ficheiro seguinte e anterior, pela ordem da lista, parando nas pontas. N: próximo por rever, dando a volta ao fim da lista; se não houver nenhum, fica onde está. R: marca como revisto e vai para o próximo por rever. P: Plan.
- "." e ",": bloco seguinte e anterior, que fica assinalado e perto do topo. B: marca o bloco assinalado e avança. Se ele estiver fora do ecrã, o B só leva ao bloco que vem a seguir ao que está à vista, sem marcar nada.
- Os atalhos funcionam com o foco no código, que é só de leitura, e não disparam numa caixa de texto nem com Ctrl ou Alt. Ao mudar de ficheiro pelo teclado, o foco vai para o código (ou para o "show" de um ficheiro fechado).
- Ctrl+F procura no ficheiro e Ctrl+Shift+F no repositório. Nos dois o texto é literal e não distingue maiúsculas. Escape fecha.
- No ficheiro, a barra fica por cima do código, sem o empurrar. Enter e Shift+Enter passam ao resultado seguinte e anterior. Conta também as linhas removidas e abre a barra que esconda um resultado. Num ficheiro fechado, só depois do "show".
- No repositório, o painel fica no lugar da lista, agrupado por ficheiro. Só procura ao carregar em Enter, uma procura de cada vez, e mostra no máximo 1000 resultados, dizendo quando há mais. Entram os ficheiros novos e ficam de fora os ignorados e os binários. Um ficheiro que está no Git mas corresponde ao `.gitignore` (`git add -f`) também não aparece, por causa do `git grep --untracked`.
- Um resultado num ficheiro alterado abre a sua diff nessa linha. Num que não mudou, abre só para leitura, com uma só coluna de números, sem marca de revisto e sem contar no "4 of 12".

### Marca
- Sem o logótipo da Anthropic ou do Claude e sem parecer um produto deles ([ADR 0003](adr/0003-so-dependencias-que-permitam-distribuir.md)).

### Aspeto

A direção é a "Route", escolhida entre três: o Mapa da diff é um percurso, uma linha vertical que se preenche à medida que revejo, com o motivo de cada ficheiro por rever. O problema do MVP é perder-me sem saber porque cada ficheiro mudou. A paleta é neutra para a cor ficar no código; verde e vermelho são só da diff.

Entra por partes: a lista na [#5](https://github.com/0lavo/crivo/issues/5) e o ficheiro aberto na [#6](https://github.com/0lavo/crivo/issues/6). Os motivos e a linha do percurso ficam para a [#7](https://github.com/0lavo/crivo/issues/7); os pontos, o contador e a caixa de revisto para a [#9](https://github.com/0lavo/crivo/issues/9). Até à #7 o título é "Files".

#### Lista
- Cada ficheiro numa entrada: pasta mais discreta e nome, na mesma linha. Nomes compridos partem a linha e nunca são cortados.
- Os ficheiros por rever mostram o motivo do mapa por baixo. Os revistos ficam com a pasta, o nome e o estado, sem o motivo, esbatidos e na mesma posição. O motivo continua por cima da diff.
- O estado (new, deleted, renamed) aparece em texto neutro. "changed" não se escreve na lista, por ser o normal; vê-se no cabeçalho do ficheiro.
- Linha vertical com um ponto por ficheiro: cheio = revisto, anel = aberto, vazio = por rever. O contador "4 of 12" fica ao lado do título "Diff map".
- Um ficheiro revisto que está aberto tem o anel com o centro cheio. Um que mudou depois de marcado volta a ter o ponto vazio e o motivo, com "changed since you reviewed it", porque a marca caiu.
- O "Plan" fica por cima do "Diff map", fora da linha e sem ponto, porque não é um ficheiro para rever.
- O ficheiro aberto tem fundo cinzento. Com as marcas por bloco ([#13](https://github.com/0lavo/crivo/issues/13)), diz também "1 of 3 blocks reviewed".
- Os "off the map" ficam no fim, fora da linha, com "Off the map: the agent gave no reason for these". Contam no "4 of 12", porque também têm de ser revistos. Cada um tem o seu ponto, com os mesmos estados, mas sem linha vertical.
- Sem mapa: ordem alfabética, com pontos mas sem linha vertical nem motivos, porque não há percurso. A app diz porque não há plano. O título passa a "Files", com o contador ao lado, no mesmo sítio.

#### Ficheiro aberto
- Em cima: caminho, estado, `+` e `−`, "Whole file" e "Mark file reviewed"; por baixo, o motivo do mapa.
- "Mark file reviewed" é uma caixa com texto no cabeçalho. É a caixa por ficheiro da [#9](https://github.com/0lavo/crivo/issues/9); o ponto na lista só mostra o estado.
- Marca por bloco ([#13](https://github.com/0lavo/crivo/issues/13)): uma caixa na margem, na primeira linha do bloco (a das linhas removidas, se as houver). Não entra na ordem do Tab: pelo teclado há o B.
- O fundo verde ou vermelho começa no sinal; os números de linha ficam sem fundo.

#### Janela
- Redimensiona-se pelas bordas e cantos, como qualquer janela do Windows.
- A lista ocupa 28% da largura, entre 280 e 540 px, com scroll próprio. O resto é do código.
- Mínimo proposto: 960×600, a confirmar na app.

#### Tipografia
- Código e caminhos: IBM Plex Mono, 14,5 px com linha de 24 px, sem ligaduras, para `!==` aparecer como está escrito.
- Motivos do mapa: Source Serif 4, 15,5 px na lista e 19 px no cabeçalho, para distinguir o texto do Agente do código.
- Botões e etiquetas: IBM Plex Sans, 13 a 14 px.
- As fontes vão dentro da app; as três são OFL 1.1 ([ADR 0003](adr/0003-so-dependencias-que-permitam-distribuir.md)).
- Usam-se os ficheiros oficiais, sem os modificar nem recortar, porque "Plex" e "Source" são nomes reservados. O aviso de licença vai com a app.

#### Cores

Há tema escuro e claro desde a [#5](https://github.com/0lavo/crivo/issues/5), a seguir o Windows. Poder mudá-lo na app fica para depois da [#9](https://github.com/0lavo/crivo/issues/9).

| Uso | Escuro | Claro |
|---|---|---|
| Fundo | `#0f1012` | `#ffffff` |
| Texto, linha preenchida e caixas | `#dcdee1` | `#1b1d20` |
| Texto secundário | `#a3a8af` | `#565b62` |
| Revistos e números de linha | `#8b9098` | `#646971` |
| Texto dos motivos na lista | `#c6c9ce` | `#33373c` |
| Linha por preencher | `#4a4e55` | `#b9bec4` |
| Separadores | `#2b2e33` | `#d9dce0` |
| Ficheiro aberto | `#22252a` | `#e9ebee` |
| Selecionado com Ctrl+A | `#1f3d61` | `#cfe1fb` |
| Adicionado: fundo | `#13291d` | `#e1f3e6` |
| Adicionado: barra | `#45b36b` | `#2a8f4c` |
| Adicionado: sinal | `#7fd69b` | `#1c6b37` |
| Removido: fundo | `#33181a` | `#fbe5e4` |
| Removido: barra | `#e0605f` | `#cf3f3c` |
| Removido: sinal | `#f49a98` | `#a32623` |
| Sintaxe: palavras-chave | `#8ab8ea` | `#1f5fa8` |
| Sintaxe: texto e números | `#dfc28a` | `#855600` |
| Sintaxe: comentários | `#a9aeb5` | `#5d636b` |
| Sintaxe: tipos | `#b5cde8` | `#2c4f78` |
| Sintaxe: funções | `#ffffff` | `#1b1d20` |

## Aceite por agora

- **Uma coluna**, com as linhas removidas e adicionadas juntas: duas colunas, com a lista ao lado, apertavam o código. Revê-se se não servir.
- **Cada clique abre toda a região escondida**, e não por partes: é um limite do CodeMirror ([ADR 0005](adr/0005-vista-de-diffs-com-codemirror-merge.md)).
- **Lista larga, até 540 px:** com muitos ficheiros obriga a fazer scroll; em troca, vê-se o motivo de cada ficheiro. Revê-se se apertar o código no portátil.

## Rejeitado

Como o resto do que fica fora, pode voltar se aparecer uma user story que o justifique.

- **Gestos tipo Tinder ou TikTok** para passar de ficheiro: não é o que quero.
- **Reordenar a lista:** basta poder saltar para qualquer ficheiro.
- **Árvore de pastas:** estragava a ordem.
- **Painel do plano à direita:** o "Plan" já é o primeiro item, e a largura fica para o código. Perde-se a comparação lado a lado do plano com o código.
- **Esconder os revistos:** as marcas bastam.
- **Ctrl+clique para seguir funções:** ajudava muito a ler o código, mas numa app própria exigia servidores de linguagem. Entrou a pesquisa no repositório.
- **Atualização automática do ecrã:** o texto saltava durante a leitura.
- **Lista compacta toda em letra de código:** mostrava mais linhas, mas sem os motivos e com o nome comprido cortado.
- **Página espaçosa com letra grande:** calma, mas com poucas linhas de código à vista.
