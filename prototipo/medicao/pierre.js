// @pierre/diffs sem React: virtualizado, a partir do patch do Git, com cores num web worker.
import { VirtualizedFileDiff, Virtualizer, processFile } from '@pierre/diffs'
import { getOrCreateWorkerPoolSingleton } from '@pierre/diffs/worker'
import Trabalhador from '@pierre/diffs/worker/worker.js?worker'
import { correr } from './comum.js'

const opcoes = {
  diffStyle: 'unified',
  theme: 'github-light',
  disableFileHeader: true,
  expandUnchanged: false,
  renderAnnotation() {
    const b = document.createElement('button')
    b.textContent = 'Marcar bloco (exemplo)'
    return b
  },
}
let pool, instancia

const raiz = () => document.querySelector('diffs-container')?.shadowRoot
const porAbrir = (nome) => (nome.endsWith('Cargo.lock') ? 'toml' : undefined)

export function criar(pai, d) {
  const ficheiro = processFile(d.patch.replace(/\r\n/g, '\n'), {
    oldFile: { name: d.antigoNome, contents: d.antigo },
    newFile: { name: d.nome, contents: d.novo },
  })
  if (porAbrir(d.nome)) ficheiro.lang = porAbrir(d.nome)
  const virtualizer = new Virtualizer()
  virtualizer.setup(document)
  instancia = new VirtualizedFileDiff(opcoes, virtualizer, undefined, pool)
  const lineAnnotations = ficheiro.hunks.map((h) => ({
    side: 'additions',
    lineNumber: Math.max(1, h.additionStart + h.additionCount - 1),
  }))
  instancia.render({ fileDiff: ficheiro, containerWrapper: pai, lineAnnotations })
}

window.pierre = { criar, raiz }

correr('pierre-diffs', {
  async preparar() {
    pool = getOrCreateWorkerPoolSingleton({
      poolOptions: { workerFactory: () => new Trabalhador() },
      highlighterOptions: { theme: 'github-light' },
    })
    await pool.initialize?.()
  },
  abrir: (d) => criar(document.getElementById('vista'), d),
  inteiro() {
    instancia.setOptions({ ...opcoes, expandUnchanged: true })
    instancia.rerender()
  },
  temTexto: () => !!raiz()?.querySelector('[data-line]'),
  temCores: () => !!raiz()?.querySelector('[data-line] span[style]'),
  estaInteiro: () => !raiz()?.querySelector('[data-separator]'),
})
