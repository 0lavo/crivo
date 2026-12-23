// Escreve um JSON por ficheiro a medir (mais uma série sintética) na pasta do portátil.
import assert from 'node:assert'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { linguagemSemCores } from './sem-cores.mjs'

const aqui = (p) => new URL(p, import.meta.url)
const t = readFileSync(aqui('../public/dados.js'), 'utf8')
const prs = JSON.parse(t.slice(t.indexOf('=') + 1))
const contar = (texto) => (texto ? texto.replace(/\n$/, '').split('\n').length : 0)

const escolhidos = [
  // falharam no portátil com até 500 alteradas
  'examples/api/src/App.svelte',
  'core/tauri/src/window.rs',
  'core/tauri/src/menu/predefined.rs',
  'core/tauri/src/manager.rs',
  'core/tauri-runtime/src/webview.rs',
  'core/tauri/src/test/mock_runtime.rs',
  'core/tauri/src/tray.rs',
  'core/tauri/src/menu/menu.rs',
  'core/tauri-runtime/src/lib.rs',
  // 501 a 1000 alteradas
  'core/tauri/src/app.rs',
  'core/tauri-runtime/src/menu.rs',
  'core/tauri/src/app/tray.rs',
  // compridos com poucas alterações
  'core/tauri-utils/src/config.rs',
  'tooling/cli/schema.json',
  // começam fechados
  'core/tauri-runtime-wry/src/lib.rs',
  'tooling/cli/Cargo.lock',
  'examples/api/src-tauri/Cargo.lock',
]

const todos = prs.flatMap((p) => p.ficheiros.filter((f) => !f.binario).map((f) => ({ ...f, pr: p.nome })))
const pequenos = todos
  .filter((f) => f.pr.startsWith('claude-config'))
  .sort((a, b) => contar(a.novo) - contar(b.novo))
  .filter((_, i, l) => i === 0 || i === l.length >> 1 || i === l.length - 1)

const amostra = [...pequenos, ...escolhidos.map((nome) => todos.find((f) => f.nome === nome))]
assert(amostra.every(Boolean), 'há um ficheiro escolhido que não está no dados.js')

const casos = amostra.map((f) => {
  const alteradas = f.numstat[0] + f.numstat[1]
  const lock = f.nome.endsWith('Cargo.lock')
  return {
    nome: f.nome, antigoNome: f.antigoNome, antigo: f.antigo, novo: f.novo, patch: f.patch, numstat: f.numstat,
    alteradas, linhas: contar(f.novo) + f.numstat[1], grupo: lock || alteradas > 1000 ? 'fechado' : 'abre',
  }
})

// Série para achar a partir de quantas linhas o scroll falha: Rust real, com uma linha alterada.
const base = ['core/tauri-runtime-wry/src/lib.rs', 'core/tauri/src/app.rs', 'core/tauri/src/window.rs', 'core/tauri-utils/src/config.rs']
  .flatMap((nome) => todos.find((f) => f.nome === nome).novo.replace(/\r/g, '').replace(/\n$/, '').split('\n'))
for (const n of [250, 500, 1000, 2000, 3000, 4000, 5000, 10000]) {
  const antigas = base.slice(0, n - 1)
  assert(antigas.length === n - 1, `a série não chega às ${n} linhas`)
  const nome = `serie-${n}.rs`
  const antigo = antigas.join('\n') + '\n'
  const patch = `diff --git a/${nome} b/${nome}\n--- a/${nome}\n+++ b/${nome}\n@@ -1,3 +1,4 @@\n+// linha acrescentada\n ${antigas.slice(0, 3).join('\n ')}\n`
  casos.push({ nome, antigoNome: nome, antigo, novo: '// linha acrescentada\n' + antigo, patch, numstat: [1, 0], alteradas: 1, linhas: n, grupo: 'serie' })
}

// O git-diff-view só corre nestes três, para comparar.
const comparar = ['core/tauri/src/window.rs', 'core/tauri/src/manager.rs', 'core/tauri-runtime-wry/src/lib.rs']

mkdirSync(aqui('../portatil/d/'), { recursive: true })
casos.forEach((c, i) => {
  c.semCores = linguagemSemCores(c.nome)
  writeFileSync(aqui(`../portatil/d/${i}.json`), JSON.stringify(c))
})
writeFileSync(
  aqui('../portatil/lista.json'),
  JSON.stringify(casos.map(({ nome, linhas, alteradas, grupo }, id) => ({ id, nome, linhas, alteradas, grupo, gdv: comparar.includes(nome) })), null, 1),
)

// Página de leitura: todos os ficheiros das duas diffs.
mkdirSync(aqui('../portatil/l/'), { recursive: true })
todos.forEach((f, i) => {
  const { nome, antigoNome, antigo, novo, patch } = f
  writeFileSync(aqui(`../portatil/l/${i}.json`), JSON.stringify({ nome, antigoNome, antigo, novo, patch }))
})
writeFileSync(aqui('../portatil/ler.json'), JSON.stringify(todos.map(({ pr, nome, numstat }, i) => ({ i, pr, nome, numstat }))))
// O cmd do Windows quer fins de linha CRLF.
for (const f of ['medir.ps1', 'correr.cmd', 'ler.cmd', 'LEIAME.txt'])
  writeFileSync(aqui(`../portatil/${f}`), readFileSync(aqui(f), 'utf8').replace(/\r?\n/g, '\r\n'))
console.log(`${casos.length} ficheiros: ${['abre', 'fechado', 'serie'].map((g) => `${casos.filter((c) => c.grupo === g).length} ${g}`).join(', ')}`)
