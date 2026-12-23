# Tauri (Rust) em vez de Wails (Go)

O Crivo usa Tauri, com o Rust reduzido ao mínimo e a lógica em TypeScript. Tem de correr bem num portátil de 8 GB, ao lado do navegador e do Claude Code, e aprender Rust também é um objetivo. Num [teste com uma app vazia](https://dawloom.com/blog/tauri-vs-electron-vs-wpf-benchmark/), o Tauri gastou cerca de 50 MB menos do que o Wails; o terminal, numa fase posterior, também tem em Rust uma biblioteca mais rodada.

Rejeitámos o Wails, apesar de o Go ser conhecido e fácil de rever, e o C# (WPF ou Avalonia), apesar de gastar menos memória, por não se querer construir em C#.

## Como se escreve o Rust

Idiomático, com bom desempenho e sem bloquear a interface. Técnicas mais complexas (`unsafe`, lifetimes elaborados, concorrência manual) só quando uma medição mostrar que fazem falta.

## Consequências

- O Rust é revisto por quem ainda o está a aprender.
- Compilar exige mais memória e disco, o que pode pesar no portátil.
- O terminal trará a parte mais difícil do Rust.
