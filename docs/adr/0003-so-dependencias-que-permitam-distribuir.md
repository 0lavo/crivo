# Só dependências que permitam distribuir o Crivo

**Importante: condiciona todas as escolhas de tecnologia.** O Crivo é para uso próprio, mas tem de poder ser dado a amigos e conhecidos para descarregarem. Por isso, só entram dependências com licenças permissivas (MIT, Apache 2.0, BSD, ISC ou equivalentes), e a licença verifica-se antes de acrescentar cada uma. Licenças como a GPL ficam de fora, porque obrigariam a distribuir o Crivo nas mesmas condições.

## Consequências

- A regra vale para o que é distribuído com a app. Uma ferramenta usada só na build, cujo código não vai dentro da app, pode ter outra licença (por exemplo, o `lightningcss`, MPL-2.0, usado pelo Vite).
- O Crivo distribuído inclui os avisos de licença das dependências.
- O Crivo não usa o logótipo da Anthropic ou do Claude nem parece um produto deles.
- Preparar a distribuição (instalador, assinatura, avisos) não faz parte do MVP.
- O Crivo tem de ser útil sem a configuração do Claude do autor: sem Mapa da diff, mostra a diff na mesma.
