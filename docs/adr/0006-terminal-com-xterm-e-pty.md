# Terminal com xterm.js e um pseudo-terminal do Windows

O Claude Code corre num terminal verdadeiro dentro do Crivo e desenha o seu próprio ecrã. O Crivo dá-lhe a letra e as cores do tema, e não interpreta o que ele escreve, a não ser para tornar clicáveis os caminhos de ficheiros alterados.

## Peças e licenças

| Peça | Para quê | Licença |
|---|---|---|
| `@xterm/xterm` 6.0.0 | desenha o terminal | MIT |
| `@xterm/addon-fit` 0.11.0 | ajusta linhas e colunas ao espaço | MIT |
| `portable-pty` 0.9.0 | abre o pseudo-terminal (ConPTY) | MIT |
| `win32job` 2.1.0 | mata o que corre num terminal quando o Crivo acaba | MIT ou Apache-2.0 |
| `sysinfo` 0.40.5 | segue a árvore de processos de um terminal | MIT (traz `ntapi`, MIT ou Apache-2.0) |

O `portable-pty` traz `bitflags`, `cfg_aliases`, `downcast-rs`, `filedescriptor`, `lazy_static`, `nix`, `serial2`, `shared_library`, `shell-words` e `winreg`: todos MIT, Apache-2.0 ou BSD-2-Clause. Cumpre o [ADR 0003](0003-so-dependencias-que-permitam-distribuir.md).

## Decisões

- **Nenhum processo fica órfão.** Cada terminal tem um *job object* do Windows: quando o Crivo fecha o seu identificador, ou acaba de qualquer maneira, o Windows mata tudo o que está lá dentro. O que um PowerShell da Microsoft Store arranca não fica no *job*, e um processo cujo pai já acabou sai da árvore. Por isso cada terminal dá ao seu programa a variável `CRIVO_TERMINAL`, que tudo o que dele arranca herda. Ao fechar um terminal ou o Crivo, ou quando o programa do terminal sai, lê-se a árvore, fecha-se o *job* (a shell morre e já não arranca mais nada) e procura-se o que sobrou, no máximo 5 vezes. Só se termina o que tem a marca desse terminal, ou o que estava na árvore com o mesmo número e a mesma hora de arranque. Para isso o Crivo lê o ambiente dos processos do computador, compara só essa variável e não guarda nada. Ver os limites em baixo.
- **Vários terminais.** Cada um tem o seu pseudo-terminal, *job* e threads. Só o Claude principal recebe os hooks do Crivo; dos outros sabe-se se estão abertos.
- **Os programas só se procuram em pastas absolutas do PATH** (o `claude` também em `~/.local/bin`): `claude.exe` ou `claude.cmd`, `codex.exe` ou `codex.cmd` (o nome do [repositório oficial](https://github.com/openai/codex)), `pwsh.exe` e, se não houver, `powershell.exe`. Uma entrada relativa correria um programa trazido pelo próprio repositório.
- **Um PowerShell está parado** se o prompt voltou depois do último Enter e não tem processos seus. O Crivo junta ao prompt uma sequência que não se vê (`OSC 7771;p`; o ConPTY deita fora uma OSC sem parâmetro).
- **O Ctrl+C interrompe.** Quem arranca o Crivo pode tê-lo mandado ignorar o Ctrl+C, e o que o Crivo lança herdaria isso. Uma chamada ao Windows no arranque desliga essa opção.
- **O `claude.cmd` do npm corre com `NoDefaultCurrentDirectoryInExePath`** e é procurado no PATH, sem a pasta na linha de comandos. Sem isto, o `cmd` correria primeiro um `node.bat` do próprio repositório, e um caminho com `&` partia-se. A variável passa para o que o `claude` lançar.
- **Três threads por sessão** (ler, escrever, esperar pelo fim), porque as três operações bloqueiam. O [ADR 0002](0002-tauri-em-vez-de-wails.md) pede para evitar concorrência manual: aqui não há alternativa mais simples.
- **A saída vai para a interface em bytes**, sem passar por texto nem JSON.
- **O `claude` só arranca quando o agente se mostra**, e continua vivo quando a vista muda para "Changes".

## Medições

Versão de release, janela de 1920×1042, memória privada do Crivo com os processos do WebView2 e sem o `claude`. Meta: menos de 300 MB.

| Momento | Memória |
|---|---|
| Experiência: `claude` aberto | 108 MB |
| Experiência: depois de 10 000 linhas | 211 MB |
| App final: depois de 12 000 linhas, vista "Both" | 186 MB |
| App final: o mesmo, vista "Agent" | 189 MB |

As 12 000 linhas apareceram em menos de 1 segundo.

### Quatro terminais

Claude principal com 12 000 linhas e três PowerShell com 10 000 cada, 1600×900, vista "Agent", sem os programas lá dentro. Meta: menos de 300 MB em repouso e depois de visitar e percorrer os quatro. O pico logo a seguir a encher pode passar.

| Momento (MB) | Sem opções (3 corridas) | Passo 1 (1 corrida) | Passo 3, o escolhido (2 corridas) |
|---|---|---|---|
| Claude com 12 000 linhas | 181 a 185 | 171 | 160 a 164 |
| Pico enquanto se enchem os terminais | 456 a 503 | 478 | 331 |
| Em repouso | 277 a 289 | 275 | 276 a 280 |
| Depois de visitar os quatro | **353 a 367** | **345** | **281 a 283** |

## Memória: recolher o lixo quando a app está parada

O que passava a meta era quase todo lixo por recolher no processo que desenha a página, e não histórico dos terminais. O Crivo arranca o WebView2 com `--js-flags="--max-semi-space-size=1 --expose-gc"` (`tauri.conf.json`) e pede uma recolha quando nada acontece há 2 s, no mínimo 15 s depois da anterior (`src/idle.ts`). Scroll, teclas, rato e texto a chegar a um terminal adiam-na. Sem `gc` não faz nada. Uma recolha demorou 12 ms.

- O **passo 1**, só `--max-semi-space-size=1`, quase não ajudou (até 20 MB, dentro da variação). Ficou, porque o passo 3 foi medido com ele; sem ele não se mediu.
- O **passo 4** (5000 linhas nos terminais do "New") não foi preciso: pouparia cerca de 20 MB.
- **`additionalBrowserArgs` substitui os argumentos do wry**, por isso repete os da versão 0.58.2 (`--disable-features=…` e `--autoplay-policy=…`). Rever ao atualizar o Tauri.
- **A Microsoft desaconselha estas opções em apps finais**, porque podem mudar ou desaparecer ([documentação](https://learn.microsoft.com/microsoft-edge/webview2/concepts/webview-features-flags)). Rever antes de distribuir o Crivo.
- **Duas cópias do Crivo com opções diferentes não abrem ao mesmo tempo:** partilham a pasta de dados do WebView2, e a segunda falha ao arrancar. Só se vê entre uma versão antiga e uma nova.
- Scroll, impressão e escrita nos terminais mediram igual com e sem as opções; as metas do [ADR 0005](0005-vista-de-diffs-com-codemirror-merge.md) continuam cumpridas.

## O que se rejeitou

- **Sem pseudo-terminal** (`tauri-plugin-shell` ou processos normais): o Claude Code não desenha o seu ecrã nos *pipes*.
- **`node-pty`:** obrigaria a distribuir o Node com o Crivo.
- **Desenhar o terminal de raiz** (por exemplo sobre `alacritty_terminal`): muito código para o que o xterm.js já faz.
- **Desenho por WebGL no xterm.js:** o desenho normal chegou; o WebGL não foi medido.

## O que fica por resolver

- Com o Crivo morto à força, um programa com janela ou consola própria arrancado de um PowerShell da Microsoft Store pode ficar a correr (medido num teste, não na app). Aceite: ao fechar normalmente não fica nada.
- O `sysinfo` termina cada processo com `taskkill`, pelo número. Não há risco de acertar noutro: abre cada processo ao lê-lo e mantém-no aberto até ao fecho, e o Windows não reutiliza um número enquanto isso (lido no código). As exceções são um processo que não se deixe abrir e um que já tenha terminado, de que o `sysinfo` larga o identificador.
- Um programa arrancado com um ambiente novo (`Start-Process -UseNewEnvironment`) cujo pai já acabou não se encontra. Um programa arrancado como administrador também não se consegue terminar (nenhum dos dois foi testado).
- Um editor, um browser ou um serviço de fundo (o do `git`, por exemplo) que só tenha arrancado a partir de um terminal termina com ele. Ao fechar, o Crivo pergunta antes; se for a shell a sair com `exit`, termina sem perguntar.

- Fechar ou trocar de pasta mata o `claude` de imediato: os hooks `SessionEnd` do utilizador não correm.
- `Ctrl+Shift+F` não tem código no terminal: o Crivo não o apanha, mas o Claude Code também não o recebe.
- Um caminho partido em duas linhas não é clicável, e um carácter de largura dupla antes dele desloca a zona clicável.
