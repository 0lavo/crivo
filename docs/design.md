# Design do Crivo

O desenho dos ecrãs. O âmbito está no [mvp.md](mvp.md) e os termos no [glossário](../GLOSSARY.md). Os textos da app são em inglês.

## Decidido

O protótipo aprovado está em `.crivo/prototipo/` (não vai no Git).

### Ecrãs
- **Nada aberto:** o nome "crivo" em furos, "Read what your agent wrote.", "Open folder…" (Ctrl+O), que também se pode largar uma pasta na janela e, se houver, "Recent": os últimos 8 projetos, a última branch vista e há quanto tempo. Uma pasta que já não existe diz isso e pode sair da lista.
- **Projeto aberto:** barra de título; lateral dos agentes; o terminal com o Claude Code à esquerda; as alterações à direita, numa folha com o canto de cima à esquerda arredondado. A folha tem o Diff map e o ficheiro aberto.

- Uma pasta copiada com o `.git` pode mandar o Git correr programas. O `fsmonitor` nunca corre, os hooks do repositório ficam desligados e o Crivo nunca vai buscar objetos em falta (um clone parcial a que faltem versões antigas diz como as descarregar); com filtros, extensões do LFS ou hooks próprios, o Crivo mostra-os e só lê depois de "Open anyway", que vale até fechar. Um `git clone` não traz nada disto. O Crivo não olha para dentro dos submódulos, porque o Git correria o que as configurações deles mandam: um submódulo aparece quando aponta para outro commit, não quando só tem alterações por commitar.

### Barra de título
- É do Crivo, não do Windows, e tem 46 px. À esquerda o símbolo, o nome do repositório (abre outra pasta), a branch, "compared with <branch principal>" e um "×" que é o "Close project". Ao centro "Agent / Both / Code". À direita "Search" (ícone e texto), "Shortcuts" e "Settings" (só ícone, com o nome ao apontar) e os três botões da janela.
- A janela redimensiona-se pelas bordas e cantos, encosta aos lados do ecrã, maximiza com duplo clique e arrasta-se pela barra.
- O aviso de "Refresh" fica dentro da barra, antes de "Search": nunca tapa os botões da janela nem move o que se está a ler.
- "Settings" abre uma janela ao centro, que fecha com Esc ou ao clicar fora. Tudo se guarda e vale logo.
  - "Appearance": o tema, System (o do Windows), Dark ou Light; o tamanho da letra do código e o do terminal, de 12 a 18 (14 por defeito); a largura do Tab no código, 2, 4 ou 8 (4).
  - "Keyboard": "Vim motions", desligado por defeito.
  - "Claude Code": "Automatic plan", ligado por defeito, com "Asks it for the plan and reading order. From the next session."; e, para quando ele precisa de mim (pergunta ou é a minha vez) e o Crivo não está à frente, piscar na barra de tarefas (ligado); o Crivo não toca som. Só o Claude Code principal avisa.

### Terminal
- Um terminal verdadeiro, um por cada Claude Code, agente ou PowerShell aberto: cada um desenha o seu próprio ecrã; o Crivo dá-lhe a letra e as cores do tema.
- "Agent", "Both" e "Code" com Ctrl+1, Ctrl+2 e Ctrl+3; a escolha fica guardada. Em "Code" o `claude` só arranca quando se mostra o agente.
- A divisão tem três pontos: arrasta-se, move-se com as setas, duplo clique repõe, entre 20% e 78%, e fica guardada. Antes de ser movida, o agente tem 60% sem alterações e 33% com elas.
- Com o foco no terminal, as teclas são do Claude Code; Alt+S sai dele (e volta). Ctrl+1, Ctrl+2 e Ctrl+3 continuam a ser do Crivo. Shift+Enter faz uma linha nova num agente (no PowerShell é do PowerShell); Ctrl+V cola; Ctrl+C com texto selecionado copia. Largar um ficheiro ou uma pasta sobre um terminal escreve lá o caminho, entre aspas se tiver espaços, parênteses ou outros sinais (simples se o PowerShell fosse executar algo do nome); largar uma pasta no resto da janela abre-a. F5 e Ctrl+R não recarregam a app; se a página recarregar de outra forma, a sessão acaba.
- Um caminho de um ficheiro alterado, escrito no terminal, abre a sua diff ao clicar. É a única coisa clicável: uma ligação escrita no terminal (OSC 8) é só texto, para o Crivo nunca abrir uma página web.
- Quando o programa de um terminal termina, diz isso e oferece abrir outro.
- O Claude Code abre em ecrã inteiro (`CLAUDE_CODE_NO_FLICKER=1`), o único desenho dele que aceita cliques, a não ser que eu tenha escolhido outro nas definições dele. Sem isso, fechar uma sessão nos primeiros segundos deixava-o no desenho clássico.

### Plano automático
- Não há ecrã novo. Quando o Crivo pede o plano, o texto aparece no terminal do Claude Code e a lateral continua em "Working". O pedido é feito uma vez; se falhar, fica sem plano e sem aviso ([ADR 0007](adr/0007-agentes-pelos-hooks.md)).

### Fechar
- "Close project" volta ao ecrã inicial sem fechar o Crivo, e termina tudo o que o projeto tinha a correr, com o que isso lançou. As marcas e as preferências ficam.
- Fechar o Crivo, fechar o projeto ou trocar de pasta pergunta quando algo se perde, e diz o quê: o Claude Code aberto, mesmo parado (a caixa dele pode ter texto escrito e não enviado), cada agente aberto pelo "New" e cada terminal com um comando a correr. Um PowerShell parado não pergunta. Fechar um destes terminais também pergunta. "Cancel" tem o foco.
- Um PowerShell tem um comando a correr se o prompt não voltou depois de um Enter ou se tem programas seus. Um programa aberto a partir dele (um editor, por exemplo) conta, mesmo depois de o comando acabar, e termina com ele.
- Não há hooks `SessionEnd` a esperar (verificado no meu PC): o Claude Code termina de imediato.

### Ícone
- Uma grelha de 3 × 3 furos que desenha um C: em cima e em baixo os três acesos, no meio só o da esquerda. Fundo `#0a0b0d`, acesos `#ffffff`, apagados só com contorno `#34383e`. Os cantos do fundo têm um raio de 22% do lado e fora deles é transparente.
- A 16, 24 e 32 px os dois apagados saem e os acesos são maiores, para o C se ler. A grelha ocupa o centro do fundo, com margem à volta.
- As fontes são `src-tauri/icons/icon.svg` e `icon-small.svg`; `node src-tauri/icons/make.mjs` gera os tamanhos.

### New
- Um botão "New" logo por baixo do último agente com nome e acima dos furos; com muitos, a lista faz scroll e o botão fica à vista. Na lateral estreita é um "+", com o nome ao apontar. O botão direito na lateral abre o mesmo menu.
- "Terminal" abre um PowerShell (o `pwsh`, se houver) na pasta do projeto. "Agent ›" mostra os agentes encontrados no PC (Claude Code e Codex) e abre o escolhido num terminal novo, na mesma pasta.
- Cada um fica na lateral com nome e "Open" ou "Closed". "Working", "Your turn", "Needs you" e os subagentes são só do Claude principal; os outros não recebem os hooks do Crivo.
- Passa-se de uns para os outros sem perder o que têm escrito. Muda-se o nome com o botão direito, Shift+F10, F2 ou duplo clique; fecha-se com o "×" ou pelo menu. O Claude Code principal também se renomeia, mas não se fecha: sem nome meu, mostra o que ele dá à conversa no título do terminal (o dele ou o do "/rename") e, enquanto não houver, "Claude Code". Apagar o meu nome volta ao dele.
- "Agents N" conta o Claude Code, os subagentes a trabalhar e os agentes do "New". Os PowerShell não contam, nem os subagentes que já terminaram.
- Dois agentes na mesma pasta podem misturar alterações, e o Crivo não diz quem fez o quê.

### Lateral dos agentes
- Em cima, sob "Agents", com nome, tarefa e tempo: o Claude Code, os subagentes a trabalhar e os terminais do "New". O anel cheio de luz quer dizer que precisa de mim; o arco a rodar, que está a trabalhar.
- Em baixo, separada por uma linha, a área "Reports": os subagentes que terminaram e cujo relatório está por ler, com o anel cheio de luz. O número conta só esses.
- Quando leio um relatório e passo para outro agente, ele cai para um furo na área "Reports". Apontar ou focar mostra quem era; clicar abre. Há pelo menos 30 furos, 6 por linha, com scroll.
- Um turno que acaba por um erro da API deixa o Claude Code como na minha vez, e não "a trabalhar".
- Um subagente mostra-se só para ler: a tarefa, o relatório formatado, sob "Report", e os passos. Nada do que ele escreveu corre nem é carregado.
- Abaixo de 1440 px de janela, ou em "Code", tem 64 px e só os símbolos (2 furos por linha).
- Com "reduzir movimento" do Windows nada se anima.

### Vista do projeto
- A coluna da esquerda tem duas vistas, "Diff map" (ou "Files", sem mapa) e "Project". Com alterações abre a primeira; sem elas, a segunda ([#74](https://github.com/0lavo/crivo/issues/74)).
- "Project" é a árvore do que está na pasta do repositório, lido do disco, menos o `.git` ([#97](https://github.com/0lavo/crivo/issues/97)). As pastas vêm primeiro, começam fechadas e só são lidas ao abrir; voltam a ser lidas no "Refresh" e ao passar para o "Project". O que o `.gitignore` exclui está a cinzento. Uma ligação que leva para fora do repositório diz "link outside" e não abre.
- Um ficheiro alterado tem um ponto, e "new" ou "renamed" em texto neutro; uma pasta com algum também tem o ponto. Os apagados só estão no Diff map, e J, K e N só percorrem o Diff map ([#75](https://github.com/0lavo/crivo/issues/75)).
- Num submódulo, ou atrás de uma ligação, o Git não diz o que exclui: nada fica a cinzento.
- Um ficheiro abre só para leitura, sem marca de revisto e sem contar no "4 of 12"; um alterado abre a sua diff.
- Pelo teclado: o Tab chega a uma linha; cima e baixo, Home e End movem; direita abre a pasta ou entra nela; esquerda fecha-a ou volta à pasta; Enter abre.
- Com a folha abaixo de 880 px, "Diff map" encolhe para os pontos e os dois botões da coluna ficam só com o ícone; "Project" guarda largura para os nomes.

### Alterações
- O Diff map é a lista da esquerda da folha, de cima para baixo pela ordem do Mapa da diff. Com a folha abaixo de 880 px encolhe para os pontos (60 px); o nome do ficheiro vê-se ao apontar e pelo teclado, e o "Plan" fica só "P".
- É uma lista simples, sem árvore de pastas, porque a árvore estragava a ordem. Cada ficheiro mostra o nome e, mais discreto, o caminho da pasta.
- "Plan" é o primeiro item, aberto ao começar a review, e há um atalho para voltar a ele.
- Os ficheiros "off the map" vão para o fim, marcados como tal. Sem mapa, a ordem é alfabética e a app diz porque não há plano.
- Cada ficheiro mostra se é novo, apagado ou renomeado; o cabeçalho do ficheiro diz sempre o estado.
- "Ignore": pelo botão direito, Shift+F10 ou a tecla de menu num ficheiro que o Git ainda não segue, "Ignore file" ou "Ignore folder <pasta>", uma por cada pasta acima dele. Num ficheiro seguido não há menu: aparece sempre.
- Os ignorados guardam-se por repositório nos dados do Crivo, sem tocar no repositório. Saem da lista, do "n of N" e do "All reviewed", e nunca ficam revistos. Um ignorado que passe a ser seguido volta à lista.
- Com algum ignorado, a lista acaba em "N ignored" (só o número quando está estreita). Abre quais são, cada um com "Stop ignoring"; se veio de uma pasta, o botão diz qual, porque volta a pasta toda.
- A pesquisa e os caminhos no terminal continuam a abrir um ficheiro ignorado, só para ler.
- Sem alterações: "No changes yet". Só neste caso, em que não há nada a ser lido, as primeiras alterações aparecem sozinhas. Com o plano aberto e o texto dele mudado, o ecrã fica como está e aparece "Refresh".

### Ficheiro aberto
- Vê-se um de cada vez.
- O cabeçalho tem o caminho, o estado, `+` e `−` e "Whole file"; por baixo, o motivo do mapa, que é o texto maior do cabeçalho.
- O rodapé tem os blocos revistos, o próximo ficheiro e "Mark reviewed" (o mesmo que R). Com o ficheiro revisto, o botão diz "Next file" e há "Unmark" para desmarcar o ficheiro inteiro; com tudo revisto diz "All reviewed".
- Um `.md` tem "Preview", que o mostra formatado. Sem alterações abre assim; alterado abre no diff. Em "Preview" não há rodapé nem marcas, porque o que foi apagado não aparece. Pesquisar volta ao texto. O plano e os relatórios dos agentes são sempre formatados.
- O plano e os relatórios têm o mesmo "Preview", ligado por defeito. Desligado, mostram o Markdown como foi escrito; o "Comment" funciona nos dois.
- No formatado, o HTML do ficheiro aparece como texto (os comentários não aparecem), os links não se clicam (o endereço vê-se ao apontar) e as imagens dão o texto alternativo.
- O código adapta-se à largura: as linhas compridas partem e não há scroll horizontal. A continuação não tem número, e copiar dá o texto original.
- Números de linha antigos e novos, com uma barra verde ou vermelha ao lado e `+` e `−`, para não depender só da cor.
- As duas colunas de números têm sempre a mesma largura: a do maior número de linha das duas versões, com um mínimo de 4 algarismos.
- Cores de sintaxe, contexto expansível e ficheiro inteiro.
- Lockfiles, binários e ficheiros com mais de 1000 linhas alteradas começam fechados. Os de texto abrem com "show"; um binário diz "binary".
- Ctrl+A seleciona só o ficheiro aberto e destaca só o que vai ser copiado: as linhas removidas não ficam destacadas. Ao copiar vem só o texto do ficheiro novo, sem linhas removidas, números nem sinais; num ficheiro apagado não há nada para copiar ([#6](https://github.com/0lavo/crivo/issues/6)).

### Markdown formatado
- O "Preview", o plano e os relatórios têm o aspeto de um README no GitHub: letra de 16 px sem serifa, títulos a negrito com uma linha nos dois primeiros níveis, código e tabelas em caixas, e "[ ]" e "[x]" como caixas que só se veem. O texto fica ao centro.
- "Aa" escolhe o tamanho (70% a 200%, também com Ctrl + scroll sobre o texto), a largura ("narrow", "medium" ou "full") e a letra ("sans" ou "serif"). Vale para os três sítios e fica guardado.

### Índice do Preview
- Num Markdown formatado com 2 ou mais títulos (até ao 3.º nível), há um tracinho por título na margem esquerda, mais curto quanto menor o título; o da secção que se está a ler é maior e no realce.
- Ao apontar, ou com o teclado, abre a lista dos títulos por cima do texto; escolher um leva lá.

### Comentários
- Com linhas selecionadas num ficheiro aberto, alterado ou não, aparece "Comment" no canto de cima do código; a tecla C faz o mesmo ([#76](https://github.com/0lavo/crivo/issues/76)).
- O mesmo no texto formatado: no "Preview", no plano e na página de um subagente (relatório incluído), com texto selecionado aparece "Comment". Sem números de linha, o que se cola diz de onde vem e cita o texto.
- Vai para o último agente em que estive: o Claude Code principal, ou um Claude Code ou Codex do "New". Ver um PowerShell ou um relatório não muda o destino; a caixa diz para quem vai.
- A caixa abre no canto de cima do código, por cima dele: um só cartão, com as linhas, o campo sem moldura própria e, em baixo, "Cancel" e "Paste". Selecionar outras linhas fecha-a e volta o "Comment"; o que se escreveu espera pela caixa seguinte.
- Na caixa, Enter cola (ao largar a tecla, para que mantida premida não envie), Shift+Enter faz uma linha nova e Esc cancela. O que se cola diz o caminho, as linhas, o trecho (linhas inteiras) e o texto, sem mais nada.
- Se a seleção toca num bloco com linhas removidas, vão também, à parte, como "Removed before line N:", ou "Removed at the end of the file:" se não houver linha a seguir. Para o que só foi apagado basta selecionar a linha ao lado ([#77](https://github.com/0lavo/crivo/issues/77)).
- Vai para a caixa desse agente **sem ser enviado**, e vários juntam-se. Depois de colados, o Crivo não os guarda. O Claude Code mostra o que foi colado recolhido, como "[Pasted text #1 +7 lines]".
- Um comentário a meio fica enquanto o projeto estiver aberto. Ao voltar ao ficheiro, ou depois de um "Refresh", a caixa reabre se as linhas forem as mesmas; se mudaram, o texto aparece na próxima caixa aberta nesse ficheiro. "Cancel" e Esc apagam-no.
- Do ficheiro só passam texto, linhas novas e tabs: um carácter de controlo podia terminar a colagem e carregar em teclas.
- Bloqueado com "Needs you" (uma colagem numa pergunta respondia-lhe) e com o Claude Code parado. Se ele ainda não arrancou (em "Code"), abrir a caixa passa para "Both", que o arranca. Ao colar com só o código à vista, passa para "Both". Depois de colar, o teclado fica no terminal do agente: outro Enter envia.

### Marcas de revisto
- Uma por bloco, para uma correção não obrigar a reler o ficheiro inteiro ([#13](https://github.com/0lavo/crivo/issues/13)). Um ficheiro com blocos está revisto quando todos estão. Um sem blocos (binário, só mudança de nome) marca-se inteiro, pelo conteúdo.
- A marca de um bloco guarda o seu conteúdo e o contexto (as 3 linhas antes e as 3 depois no ficheiro antigo), não o número da linha. O bloco só está lido se os dois forem os mesmos; entre blocos iguais também no contexto, contam a ordem e quantos são.
- Só o bloco que mudou perde a marca: mexer num vizinho não muda o ficheiro antigo. Uma mudança vinda da main a 3 linhas ou menos de um bloco faz cair a marca; mais longe, não (substitui, para estes ficheiros, a regra da [#9](https://github.com/0lavo/crivo/issues/9)).
- Única exceção a uma marca nunca passar para um bloco que não li: entre blocos com o mesmo conteúdo e o mesmo contexto, pode passar.
- Mudar, juntar ou tirar um de vários blocos iguais (mesmo conteúdo e contexto) tira a marca aos outros. Aceite: erra para o lado seguro.
- Num ficheiro que não é UTF-8, bytes diferentes aparecem iguais (o carácter de substituição, U+FFFD). Se o texto o tiver, a marca de cada bloco leva também a versão do ficheiro: qualquer mudança tira todas as marcas desse ficheiro. Num ficheiro apagado não há versão a comparar ([#34](https://github.com/0lavo/crivo/issues/34)).
- Um bloco que sai do ficheiro e volta igual continua lido, se entretanto não marcar nem desmarcar outro bloco do ficheiro.
- "Mark reviewed" (ou R) marca todos os blocos e "Unmark" desmarca-os. Uma marca por ficheiro já guardada, e ainda válida, passa a marcar todos.
- Um contador mostra o que falta ("4 of 12").
- Os revistos ficam esbatidos, na mesma posição, para não se perder o sítio.
- Um ficheiro que mudou depois de marcado diz "changed since you reviewed it".

### Alterações, teclado e pesquisa
- Quando há alterações, aparece um aviso com o botão "Refresh" na barra de título, sem empurrar o texto. Nada muda até carregar, para o texto não saltar durante a leitura.
- Em "Agent" o aviso não aparece, porque não há nada a ser lido. Ao voltar a ver o código ("Both" ou "Code"), o que mudou entra sozinho, no mesmo ficheiro e na mesma linha ([#73](https://github.com/0lavo/crivo/issues/73)).
- A app verifica a cada 5 segundos, só a ler, e pára com a janela minimizada. Contam os commits, os ficheiros novos, novas edições a um ficheiro já alterado, a troca de branch, a mudança do merge-base e o `.crivo/revisao.md`.
- Ao atualizar, mantêm-se o ficheiro aberto, a vista (inteiro ou dobrado) e a linha do ficheiro novo que estava no topo, mesmo que tenham entrado linhas acima; se foi apagada, a mais próxima. Se o ficheiro aberto deixou de ter alterações, a app diz. Se a atualização falhar, fica o ecrã anterior e o aviso mostra o erro.
- A review faz-se toda pelo teclado. A lista de atalhos vê-se na app ("?" ou o botão "Shortcuts", na barra de título) e o foco é visível: o código em foco tem uma moldura cinzenta.
- J e K: ficheiro seguinte e anterior, pela ordem da lista, parando nas pontas. N: próximo por rever, dando a volta ao fim da lista; se não houver nenhum, fica onde está. R: marca como revisto e vai para o próximo por rever. P: Plan.
- "." e ",": bloco seguinte e anterior, que fica assinalado e perto do topo. B: marca o bloco assinalado e avança (com "Vim motions", no código o "b" anda uma palavra para trás e é Shift+B que marca). Se ele estiver fora do ecrã, o B só leva ao bloco que vem a seguir ao que está à vista, sem marcar nada.
- Os atalhos funcionam com o foco no código, que é só de leitura, e não disparam numa caixa de texto nem com Ctrl ou Alt. Com uma lista aberta por cima (atalhos, ignorados, Settings ou um menu), só o "?" passa, e o Esc fecha a lista. Ao mudar de ficheiro pelo teclado, o foco vai para o código (ou para o "show" de um ficheiro fechado).
- Com "Vim motions", no código: h j k l (com contagem antes), w b e, 0 ^ $, gg e G, { }, Ctrl+D e Ctrl+U movem; v e V selecionam e y copia (C comenta a seleção das linhas do ficheiro); "/" procura; "]c", "[c" e m passam e marcam blocos; J e K mudam de ficheiro, porque j e k passam a mover. O número da linha onde se está fica assinalado. As linhas apagadas também se percorrem, com os mesmos movimentos, e com v, V e y selecionam-se e copiam-se; lá o cursor é desenhado pelo Crivo, e uma seleção não passa de um bloco apagado para as outras linhas (nem das outras para ele). Num texto formatado (plano, "Preview" e relatório) só j, k, gg, G, Ctrl+D e Ctrl+U fazem scroll (as outras teclas de movimento não fazem nada, para o "b" não marcar um bloco), e na árvore do "Project" h j k l são as setas. Nada disto altera o texto. A lista do "?" mostra as teclas.
- Ctrl+F procura no ficheiro e Ctrl+Shift+F no repositório. Nos dois o texto é literal e não distingue maiúsculas. Escape fecha; no campo de uma pesquisa não toca num comentário a meio, e com uma pergunta no ecrã só responde a ela. Fora dos campos, o Escape só fecha a caixa de comentário do lado onde está o teclado.
- No ficheiro, a barra fica por cima do código, sem o empurrar. Enter e Shift+Enter passam ao resultado seguinte e anterior. Conta também as linhas removidas e abre a barra que esconda um resultado. Num ficheiro fechado, só depois do "show".
- No repositório, o painel fica no lugar do Diff map, agrupado por ficheiro. Só procura ao carregar em Enter, uma procura de cada vez, e mostra no máximo 1000 resultados, dizendo quando há mais. Entram os ficheiros novos e ficam de fora os ignorados e os binários. Um ficheiro que está no Git mas corresponde ao `.gitignore` (`git add -f`) também não aparece, por causa do `git grep --untracked`.
- Limite conhecido: com um ficheiro já renomeado aberto, renomeá-lo outra vez e carregar em "Refresh" diz que já não tem alterações, em vez de seguir o novo nome.
- Um resultado num ficheiro alterado abre a sua diff nessa linha. Num que não mudou, abre só para leitura, com uma só coluna de números, sem marca de revisto e sem contar no "4 of 12".

### Marca
- O nome em furos e as prints do README estão em `.github/readme/` (claro e escuro), e a imagem de partilha em `.github/social-preview.png`. Refazem-se quando o aspeto da app mudar, com um projeto inventado e nada de pessoal à vista.
- Sem o logótipo da Anthropic ou do Claude e sem parecer um produto deles ([ADR 0003](adr/0003-so-dependencias-que-permitam-distribuir.md)).

### Aspeto

A direção continua a ser a "Route": o Mapa da diff é um percurso, uma linha vertical que se preenche à medida que revejo, com o motivo de cada ficheiro por rever. A paleta é neutra para a cor ficar no código; verde e vermelho são só da diff. Os agentes usam o mesmo vocabulário: anéis e furos de um crivo.

#### Percurso
- Cada ficheiro numa entrada: pasta mais discreta e nome, na mesma linha. Nomes compridos partem a linha nas barras, nunca dentro da extensão, e nunca são cortados.
- Os ficheiros por rever mostram o motivo do mapa por baixo. Os revistos ficam esbatidos, na mesma posição, sem o motivo.
- O estado (new, deleted, renamed) aparece em texto neutro; "changed" não se escreve na lista.
- Linha vertical com um ponto por ficheiro: cheio = revisto, anel = aberto, vazio = por rever. O ponto revisto e a linha já preenchida são no [realce](#realce), e o ponto revisto é um pouco maior. O contador "4 of 12" fica ao lado do título "Diff map".
- Um ficheiro revisto que está aberto tem o anel com o centro cheio. Um que mudou depois de marcado volta a ter o ponto vazio e o motivo, com "changed since you reviewed it".
- O "Plan" fica por cima do "Diff map", fora da linha e sem ponto.
- O ficheiro aberto tem fundo cinzento e diz "1 of 3 blocks reviewed".
- Os "off the map" ficam no fim, fora da linha, com "Off the map: the agent gave no reason for these". Contam no "4 of 12". Cada um tem o seu ponto, sem linha vertical.
- Sem mapa: ordem alfabética, com pontos mas sem linha nem motivos. O título passa a "Files".

#### Medidas
- Barra de título: 46 px. A folha das alterações tem cantos de 9 px em cima, à esquerda.
- Lateral: 224 px; 64 px abaixo de 1440 px de janela ou em "Code". Furos de 16 px.
- Diff map: 280 px; só pontos (60 px) quando a folha tem menos de 880 px.
- Divisão: entre 20% e 78%.
- Mínimo da janela: 960×600.
- Marca por bloco: uma caixa na margem, na primeira linha do bloco. Não entra na ordem do Tab: pelo teclado há o B.
- O fundo verde ou vermelho começa no sinal; os números de linha ficam sem fundo.

#### Tipografia
- Código, terminal e caminhos: IBM Plex Mono, sem ligaduras, para `!==` aparecer como está escrito. No código e no terminal, 14 px; no código, com linha de 24 px.
- Motivos do mapa: Source Serif 4, 15 px na lista e 17 px no cabeçalho, para distinguir o texto do Agente do código.
- Botões e etiquetas: IBM Plex Sans, 13 a 14 px.
- A escala é curta e sem meios pixels: 11 (teclas), 13, 14, 15, 17, 26 e 38.
- Ctrl com + e − aumenta e diminui tudo; Ctrl+0 repõe. Não fica guardado.
- O que termina alguma coisa nunca é o botão destacado: tem borda e texto vermelhos.
- Área de clique de 20 px ou mais, também nos furos e na divisão, que se desenham mais pequenos.
- Todos os botões têm a mesma borda fina e cantos de 6 px; as linhas das listas e os botões da janela não. As escolhas de uma entre poucas ("Agent / Both / Code", "Theme", "Tab width", "Diff map / Project") são uma cápsula sem borda, com opções de 28 px de altura e a escolhida preenchida. Também não têm borda o "×" das Settings nem os "−" e "+" dos tamanhos de letra, que vão numa cápsula igual. Alturas: 30 px, 36 px nos de ação e 40 px no "Open folder…". Os atalhos aparecem desenhados como teclas. Os ícones são desenhados na app.
- As fontes vão dentro da app; as três são OFL 1.1 ([ADR 0003](adr/0003-so-dependencias-que-permitam-distribuir.md)). Usam-se os ficheiros oficiais, sem os modificar nem recortar.

#### Cores

| Uso | Escuro | Claro |
|---|---|---|
| Fundo da app e do terminal | `#0a0b0d` | `#eef0f2` |
| Fundo da zona das alterações | `#121417` | `#ffffff` |
| Separadores | `#292c31` | `#d9dce0` |
| Texto | `#dcdee1` | `#1b1d20` |
| Texto secundário | `#a3a8af` | `#565b62` |
| Revistos e números de linha | `#8b9098` | `#5f646c` |
| Motivos na lista | `#c6c9ce` | `#33373c` |
| Linha por preencher e pontos da divisão | `#4a4e55` | `#b9bec4` |
| Furos vazios | `#34383e` | `#c9cdd2` |
| Ficheiro aberto | `#22252a` | `#e9ebee` |
| Agente escolhido | `#22252a` | `#dfe2e6` |
| Realce | `#ffffff` | `#1b1d20` |
| Botão principal: texto | `#0f1012` | `#ffffff` |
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

#### Realce

No tema escuro é um branco de luz, plano: sem brilho, sombra, gradiente nem raios à volta. No claro é o escuro do texto, porque branco sobre branco não se vê.

- Aparece no símbolo e no nome "crivo", nos revistos (o ponto e a linha do Diff map e as caixas de bloco), no anel "precisa de mim" e no arco "a trabalhar" dos agentes e no botão principal, que ao apontar leva 10% da cor do seu texto.
- Como não há branco mais claro do que `#ffffff`, as bolinhas do símbolo e do nome, os pontos revistos, o anel e o arco são um pouco maiores, para o branco se notar.

## Aceite por agora

- **Uma coluna**, com as linhas removidas e adicionadas juntas: duas colunas, com o percurso e o terminal ao lado, apertavam o código. Revê-se se não servir.
- **Cada clique abre toda a região escondida**, e não por partes: é um limite do CodeMirror ([ADR 0005](adr/0005-vista-de-diffs-com-codemirror-merge.md)).
- **Diff map com motivos:** com muitos ficheiros obriga a fazer scroll; em troca, vê-se o motivo de cada um. Com pouco espaço encolhe para pontos.

## Rejeitado

Como o resto do que fica fora, pode voltar se aparecer uma user story que o justifique.

- **Gestos tipo Tinder ou TikTok** para passar de ficheiro: não é o que quero.
- **Reordenar a lista:** basta poder saltar para qualquer ficheiro.
- **Árvore de pastas no Diff map:** estragava a ordem. A árvore é uma vista à parte, "Project".
- **Painel do plano à direita:** o "Plan" já é o primeiro item, e a largura fica para o código. Perde-se a comparação lado a lado do plano com o código.
- **Tirar PASS ou FAIL do texto de um relatório:** o texto é livre; adivinhar dava vereditos errados. O protótipo dizia "one FAIL"; a app diz "Report".
- **Esconder os revistos:** as marcas bastam.
- **Ctrl+clique para seguir funções:** ajudava muito a ler o código, mas numa app própria exigia servidores de linguagem. Entrou a pesquisa no repositório.
- **Atualização automática do ecrã:** o texto saltava durante a leitura.
- **Lista compacta toda em letra de código:** mostrava mais linhas, mas sem os motivos e com o nome comprido cortado.
- **Página espaçosa com letra grande:** calma, mas com poucas linhas de código à vista.
- **Uma cor própria para o Crivo** (o amarelo do grão, `#FFD65C`, ou cores à escolha nas Settings): vi na app e não gostei.
- **Efeito de luz no realce** (brilho, sombra ou raios à volta): não gostei.
