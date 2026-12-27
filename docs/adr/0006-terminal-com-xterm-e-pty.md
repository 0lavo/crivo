# Terminal com xterm.js e um pseudo-terminal do Windows

O Claude Code corre num terminal verdadeiro dentro do Crivo e desenha o seu próprio ecrã. O Crivo dá-lhe a letra e as cores do tema, e não interpreta o que ele escreve, a não ser para tornar clicáveis os caminhos de ficheiros alterados.

## Peças e licenças

| Peça | Para quê | Licença |
|---|---|---|
| `@xterm/xterm` 6.0.0 | desenha o terminal | MIT |
| `@xterm/addon-fit` 0.11.0 | ajusta linhas e colunas ao espaço | MIT |
| `portable-pty` 0.9.0 | abre o pseudo-terminal (ConPTY) | MIT |
| `win32job` 2.1.0 | mata o `claude` e os seus processos com o Crivo | MIT ou Apache-2.0 |

O `portable-pty` traz `bitflags`, `cfg_aliases`, `downcast-rs`, `filedescriptor`, `lazy_static`, `nix`, `serial2`, `shared_library`, `shell-words` e `winreg`: todos MIT, Apache-2.0 ou BSD-2-Clause. Cumpre o [ADR 0003](0003-so-dependencias-que-permitam-distribuir.md).

## Decisões

- **Nenhum processo fica órfão.** O `claude` entra num *job object* do Windows: quando o Crivo fecha o seu identificador, ou acaba de qualquer maneira, o Windows mata tudo o que está lá dentro. Testado a matar só o Crivo à força.
- **O `claude` só se procura em pastas absolutas do PATH e em `~/.local/bin`.** Uma entrada relativa correria um `claude` trazido pelo próprio repositório.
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

## O que se rejeitou

- **Sem pseudo-terminal** (`tauri-plugin-shell` ou processos normais): o Claude Code não desenha o seu ecrã nos *pipes*.
- **`node-pty`:** obrigaria a distribuir o Node com o Crivo.
- **Desenhar o terminal de raiz** (por exemplo sobre `alacritty_terminal`): muito código para o que o xterm.js já faz.
- **Desenho por WebGL no xterm.js:** o desenho normal chegou; o WebGL não foi medido.

## O que fica por resolver

- Fechar ou trocar de pasta mata o `claude` de imediato: os hooks `SessionEnd` do utilizador não correm.
- `Ctrl+Shift+F` não tem código no terminal: o Crivo não o apanha, mas o Claude Code também não o recebe.
- Um caminho partido em duas linhas não é clicável, e um carácter de largura dupla antes dele desloca a zona clicável.
