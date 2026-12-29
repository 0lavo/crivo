# Só dependências que permitam distribuir o Crivo

**Importante: condiciona todas as escolhas de tecnologia.** O Crivo é para uso próprio, mas tem de poder ser dado a amigos e conhecidos para descarregarem. Por isso, só entram dependências com licenças permissivas (MIT, Apache 2.0, BSD, ISC ou equivalentes), e a licença verifica-se antes de acrescentar cada uma. Licenças como a GPL ficam de fora, porque obrigariam a distribuir o Crivo nas mesmas condições.

## Consequências

- A regra vale para o que é distribuído com a app. Uma ferramenta usada só na build, cujo código não vai dentro da app, pode ter outra licença (por exemplo, o `lightningcss`, MPL-2.0, usado pelo Vite).
- O Crivo distribuído inclui os avisos de licença das dependências.
- Para fontes, a OFL 1.1 conta como equivalente, porque deixa distribuí-las dentro da app sem impor a licença ao Crivo. As fontes continuam OFL e não se vendem sozinhas.
- A MPL-2.0 e a Unicode-3.0 também se aceitam no que vai dentro da app, porque nenhuma impõe a licença ao Crivo: a Unicode-3.0 é permissiva, e a MPL-2.0 só obriga a manter abertos os ficheiros da própria biblioteca. Entram com o Tauri: os crates `icu` (Unicode-3.0) e o `option-ext` (MPL-2.0). Os `cssparser`, `cssparser-macros`, `selectors` e `dtoa-short`, também MPL-2.0, vêm com o Tauri mas só são usados na build.
- O Crivo não usa o logótipo da Anthropic ou do Claude nem parece um produto deles.
- Da distribuição entraram no MVP o `.zip` com o `crivo.exe` e os avisos de licença. O instalador e a assinatura não entraram.
- O Crivo tem de ser útil sem a configuração do Claude do autor: sem Mapa da diff, mostra a diff na mesma.
