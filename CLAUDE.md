## Agent skills

### Issue tracker

Issues live in GitHub Issues (`0lavo/crivo`), managed with `gh`. See `docs/agents/issue-tracker.md`.

### Triage labels

Default labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context. See `docs/agents/domain.md`.

## Mentor

Cada PR de uma issue inclui a atualização do `MENTOR.md` (onde estamos, próximo passo e o que já fizemos). Faz-se depois de eu aprovar a review e antes do merge, para não precisar de um PR só para o mentor.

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
## Pedido
## Plano
## Mapa da diff
1. `caminho/do/ficheiro`: o que mudou e porquê
```
