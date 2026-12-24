## Agent skills

### Issue tracker

Issues live in GitHub Issues (`0lavo/crivo`), managed with `gh`. See `docs/agents/issue-tracker.md`.

### Triage labels

Default labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context. See `docs/agents/domain.md`.

## Mentor

Cada PR de uma issue inclui a atualização do `MENTOR.md` (onde estamos, próximo passo e o que já fizemos). Faz-se depois de eu aprovar a review e antes do merge, para não precisar de um PR só para o mentor.

## Língua

Em inglês: interface, código, comentários, README, commits, issues e PRs. Também em inglês: os ficheiros de `.claude/agents/` e os `docs/agents/verifier-*.md`. Em português: `CLAUDE.md`, `MENTOR.md`, `GLOSSARY.md`, o MVP, os ADRs, o resto de `docs/agents/`, os relatórios dos verificadores e as conversas.

## Rust

Segue o [ADR 0002](docs/adr/0002-tauri-em-vez-de-wails.md). Explica cada conceito novo em 1–2 linhas, só na primeira vez; eu só revejo, por isso escreves todo o código.

## Plano e mapa da diff

Em tarefas que mudem ficheiros, escreve `.crivo/revisao.md` na raiz do repositório.

- Se não existir, cria `.crivo/.gitignore` com uma única linha: `*`. Não mexas no `.gitignore` do projeto.
- Depois do meu "aprovado" e de criares a branch, antes de programar: substitui o ficheiro pelo pedido e plano.
- Na Fase 4: acrescenta o Mapa da diff, com todos os ficheiros alterados pela ordem de leitura.
- Depois de correções, atualiza o mapa. Se eu aprovar uma mudança de plano, acrescenta-a sem apagar o anterior.
- O nome da branch lê-se em `.git/HEAD`, sem correr `git`.

Formato:

```markdown
---
branch: feat/nome
---
## Request
## Plan
## Diff map
1. `caminho/do/ficheiro`: o que mudou e porquê
```

## Prints e gravações

Para ti e para o verificador completo, sempre:

- Prints e gravações só da janela do Crivo.
- Grava só quando uma print não chegar, por exemplo para ver o ecrã a saltar no scroll.
- Apaga tudo assim que acabares a verificação; nada fica no repositório nem no computador.

## Série #5 a #9

A apagar no fim da #9.

- O plano de cada issue conta como aprovado: escreve-o em `.crivo/revisao.md`, com o que vai ser testado, e avança. No fim da issue, passa à seguinte sem esperar por mim, exceto na #6.
- Uma branch por issue, criada a partir da anterior (a #5 a partir da main). Sem PR nem merge. O MENTOR.md só muda quando eu aprovar cada review.
- Faz commit a cada teste que passe e push da branch no fim de cada issue.
- O verificador rápido recebe também a branch base.
- Antes de passar à issue seguinte, copia `.crivo/revisao.md` para `.crivo/revisoes/<número>.md`.
- Mantém `.crivo/progresso.md` com a issue e a branch atuais, o que está feito, o próximo passo, os NOT PROVEN e os casos raros. Se eu disser "continua a série", lê-o, confirma-o com o Git e retoma daí.
- PARA e mostra-me se: houver FAIL ao fim de 2 rondas; os docs e a issue se contradisserem; for preciso mudar um critério, uma meta ou o âmbito; uma dependência não couber no ADR 0003; ou o resto depender de uma decisão ou prova minha.
- NOT PROVEN que só eu posso provar, como medições no portátil, não te param: anota e segue. Os casos raros também se anotam, sem os corrigires.

## Skills

Neste projeto o superpowers está desativado (`.claude/settings.json`). Esta secção substitui todas as referências ao superpowers do CLAUDE.md global; o resto do global mantém-se.

- **Issue já bem definida**, mesmo grande: basta o plano da Fase 1.
- **Tarefa aberta:** pede-me `/mattpocock-skills:grill-with-docs`.
- **Trabalho para vários PRs ainda sem issues:** pede-me `/mattpocock-skills:to-spec` e depois `/mattpocock-skills:to-tickets`.
- **Implementar:** uma issue de cada vez. Em lógica nova e em correções de bugs, chama sempre `mattpocock-skills:tdd`, um teste de cada vez. O plano da issue diz o que vai ser testado e por que função ou comando; aprovar o plano confirma isso. Sem TDD só em aspeto, configuração e protótipos, e dizes porquê. No fim, mostra cada teste a falhar antes do código e a passar depois.
- **Bug difícil:** `mattpocock-skills:diagnosing-bugs`.
- **Verificar:** a lista da Fase 3 e, a seguir, o verificador rápido.
- **Reviews:** não corras code reviews automáticas. Eu leio a diff primeiro e só depois peço `/ponytail-review`.
- **Skills que só eu posso chamar:** não as corras nem as imites. Diz-me o comando exato e **PARA**.
- **Entrevistas:** podes fazer várias perguntas por ronda.
- **Subagentes:** só quando houver partes realmente independentes, com o modelo `sonnet`, ou `haiku` para pesquisa simples.
- Há dois verificadores, com as regras comuns em `docs/agents/verifier-rules.md`. São exceção às regras de reviews e de subagentes, e não substituem a minha leitura da diff.
  - O rápido (`fast-verifier`) corre no fim de cada issue, depois da Fase 3, com o número da issue, a branch e a branch base.
  - O completo (`complete-verifier`) só corre quando eu mandar, antes do merge de um grupo de issues. Antes de o lançares, avisa-me, porque abre janelas e usa a minha área de transferência.
- Enquanto o rápido corre, não alteres ficheiros nem compiles. Podes responder-me, ler código e planear a issue seguinte.
- NOT PROVEN "para o completo" não te para: anota em `.crivo/progresso.md`.
- O que se segue vale para os dois.
- Com FAIL, corriges tu, com um teste que falhe primeiro, e ele volta a correr. Ao fim de 2 rondas ainda com FAIL, PARA e mostra-me.
- Conta como falha um erro num critério a que um verificador deu PASS, seja quem for que o encontre, e um FAIL que estava errado; NOT PROVEN não conta. Regista a falha em `docs/agents/verifier-misses.md`, com qual dos dois falhou, e corrige o erro com um teste que falhe primeiro.
- Se um teste, tipo ou lint impedir o erro de voltar, basta isso. Só se não der, ou se o FAIL estava errado, propõe uma mudança curta e geral no verificador ou nas regras comuns.
- Antes de propores a mudança, corre o verificador alterado, numa cópia temporária, sobre a versão que tinha a falha e mostra que agora acerta.
- Nunca mudes os verificadores nem as regras comuns sem a minha aprovação, nem os tornes menos exigentes para uma issue passar.
- Antes e depois de cada corrida de um verificador, compara o estado do repositório (ficheiros, branches e commits). Se mudou, PARA e mostra-me.
