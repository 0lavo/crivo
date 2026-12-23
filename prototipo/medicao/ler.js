// A mesma diff no CodeMirror e no git-diff-view, para ler e comparar.
import { mount, unmount } from 'svelte'
import { criar } from './cm.js'
import Gdv from './Gdv.svelte'

const el = (id) => document.getElementById(id)
const vista = el('vista')
const lista = await (await fetch('ler.json')).json()
let dados, lib = 'cm', editor, componente

for (const pr of new Set(lista.map((f) => f.pr))) {
  const grupo = el('ficheiro').appendChild(document.createElement('optgroup'))
  grupo.label = pr
  for (const f of lista.filter((x) => x.pr === pr)) grupo.appendChild(new Option(`${f.nome}  (+${f.numstat[0]} −${f.numstat[1]})`, f.i))
}

async function desenhar() {
  editor?.destroy()
  if (componente) unmount(componente)
  editor = componente = null
  vista.textContent = ''
  scrollTo(0, 0)
  for (const id of ['cm', 'gdv']) el(id).setAttribute('aria-pressed', id === lib)
  if (!dados.patch.includes('\n@@ ')) return (vista.textContent = 'Sem linhas alteradas.')
  if (lib === 'cm') editor = criar(vista, dados)
  else {
    componente = mount(Gdv, { target: vista })
    componente.abrir(dados, true)
  }
  await new Promise(requestAnimationFrame)
  if (el('inteiro').checked) (editor ?? componente).inteiro()
}

async function escolher() {
  const f = lista.find((x) => x.i === +el('ficheiro').value)
  dados = await (await fetch(`l/${f.i}.json`)).json()
  // Os totais vêm sempre do Git, não do que a biblioteca desenha.
  const blocos = dados.patch.split('\n').filter((l) => l.startsWith('@@ ')).length
  el('totais').textContent = `+${f.numstat[0]} −${f.numstat[1]} · ${blocos} blocos`
  await desenhar()
}

el('ficheiro').onchange = escolher
el('inteiro').onchange = desenhar
for (const id of ['cm', 'gdv']) el(id).onclick = () => ((lib = id), desenhar())
await escolher()
