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

Em inglês: interface, código, comentários, README, commits, issues e PRs. Em português: `CLAUDE.md`, `MENTOR.md`, `GLOSSARY.md`, o MVP, os ADRs, `docs/agents/` e as conversas.

## Rust

Segue o [ADR 0002](docs/adr/0002-tauri-em-vez-de-wails.md). Explica cada conceito novo em 1–2 linhas, só na primeira vez; em cada issue com Rust, sugere uma parte pequena para eu escrever e tu reveres.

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

## Skills

Neste projeto o superpowers está desativado (`.claude/settings.json`). Esta secção substitui todas as referências ao superpowers do CLAUDE.md global; o resto do global mantém-se.

- **Issue já bem definida**, mesmo grande: basta o plano da Fase 1.
- **Tarefa aberta:** pede-me `/mattpocock-skills:grill-with-docs`.
- **Trabalho para vários PRs ainda sem issues:** pede-me `/mattpocock-skills:to-spec` e depois `/mattpocock-skills:to-tickets`.
- **Implementar:** uma issue de cada vez, com `mattpocock-skills:tdd` quando fizer sentido.
- **Bug difícil:** `mattpocock-skills:diagnosing-bugs`.
- **Verificar:** a lista da Fase 3 chega, sem skill extra.
- **Reviews:** não corras code reviews automáticas. Eu leio a diff primeiro e só depois peço `/ponytail-review`.
- **Skills que só eu posso chamar:** não as corras nem as imites. Diz-me o comando exato e **PARA**.
- **Entrevistas:** podes fazer várias perguntas por ronda.
- **Subagentes:** só quando houver partes realmente independentes, com o modelo `sonnet`, ou `haiku` para pesquisa simples.
