// @codemirror/merge com os blocos do Git, dois números de linha e um botão por bloco.
import { selectAll } from '@codemirror/commands'
import { LanguageDescription, defaultHighlightStyle, syntaxHighlighting } from '@codemirror/language'
import { languages } from '@codemirror/language-data'
import { Change, getChunks, unifiedMergeView } from '@codemirror/merge'
import { Compartment, EditorState, StateField } from '@codemirror/state'
import { Decoration, EditorView, GutterMarker, WidgetType, gutter, keymap, lineNumbers } from '@codemirror/view'
import { correr } from './comum.js'

const semCR = (t) => t.replace(/\r\n/g, '\n')

// Alterações (em posições de texto) lidas dos blocos do Git: a biblioteca não calcula a diff.
function mudancas(patch, antigo, novo) {
  const inicios = (t) => {
    const p = [0]
    for (let i = t.indexOf('\n'); i >= 0; i = t.indexOf('\n', i + 1)) p.push(i + 1)
    return (n) => p[n] ?? t.length
  }
  const a = inicios(antigo), b = inicios(novo)
  const saida = []
  let la = 0, lb = 0, aberto = null, dentro = false
  const fechar = () => {
    if (aberto) saida.push(new Change(a(aberto[0]), a(la), b(aberto[1]), b(lb)))
    aberto = null
  }
  for (const linha of patch.split('\n')) {
    const m = linha.match(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/)
    if (m) {
      fechar()
      dentro = true
      // Com contagem 0, o Git indica a linha anterior.
      la = +m[1] - (m[2] === '0' ? 0 : 1)
      lb = +m[3] - (m[4] === '0' ? 0 : 1)
    } else if (!dentro || linha[0] === '\\') continue
    else if (linha[0] === '-') (aberto ??= [la, lb]), la++
    else if (linha[0] === '+') (aberto ??= [la, lb]), lb++
    else if (linha[0] === ' ') fechar(), la++, lb++
  }
  fechar()
  return saida
}

// Número antigo de cada linha; nas removidas, os números ficam empilhados junto ao widget.
class Numeros extends GutterMarker {
  constructor(texto) {
    super()
    this.texto = texto
  }
  eq(o) {
    return o.texto === this.texto
  }
  toDOM() {
    const div = document.createElement('div')
    div.style.whiteSpace = 'pre'
    div.textContent = this.texto
    return div
  }
}

const linhasA = (doc, de, ate) => (de === ate ? 0 : doc.lineAt(Math.min(ate, doc.length + 1) - 1).number - doc.lineAt(de).number + 1)

function numerosAntigos(original) {
  return gutter({
    class: 'cm-antigos',
    lineMarker(view, linha) {
      const info = getChunks(view.state)
      if (!info) return null
      const n = view.state.doc.lineAt(linha.from).number
      let desvio = 0
      for (const c of info.chunks) {
        if (linha.from < c.fromB) break
        if (linha.from < c.toB) return null
        desvio += linhasA(original, c.fromA, c.toA) - linhasA(view.state.doc, c.fromB, c.toB)
      }
      return new Numeros(String(n + desvio))
    },
    widgetMarker(view, _widget, bloco) {
      const c = getChunks(view.state)?.chunks.find((x) => x.fromB === bloco.from && x.toA > x.fromA)
      if (!c) return null
      const primeira = original.lineAt(c.fromA).number
      return new Numeros(Array.from({ length: linhasA(original, c.fromA, c.toA) }, (_, i) => primeira + i).join('\n'))
    },
  })
}

class Botao extends WidgetType {
  constructor(n) {
    super()
    this.n = n
  }
  eq(o) {
    return o.n === this.n
  }
  toDOM() {
    const b = document.createElement('button')
    b.className = 'bloco'
    b.textContent = `Marcar bloco ${this.n} (exemplo)`
    return b
  }
}

const botoesDe = (state) =>
  Decoration.set(
    (getChunks(state)?.chunks ?? []).map((c, i) => {
      const fim = state.doc.lineAt(Math.min(c.toB > c.fromB ? c.toB - 1 : c.fromB, state.doc.length)).to
      return Decoration.widget({ widget: new Botao(i + 1), block: true, side: 1 }).range(fim)
    }),
    true,
  )
const botoes = StateField.define({
  create: botoesDe,
  update: (v, tr) => (tr.docChanged ? botoesDe(tr.state) : v),
  provide: (f) => EditorView.decorations.from(f),
})

const lingua = new Compartment()
const vistaInteira = new Compartment()

export function criar(pai, d) {
  const antigo = semCR(d.antigo), novo = semCR(d.novo)
  const original = EditorState.create({ doc: antigo }).doc
  const alteracoes = mudancas(semCR(d.patch), antigo, novo)
  const fusao = (inteiro) =>
    unifiedMergeView({
      original: antigo,
      diffConfig: { override: () => alteracoes },
      mergeControls: false,
      highlightChanges: false,
      ...(inteiro ? {} : { collapseUnchanged: { margin: 3, minSize: 4 } }),
    })
  const view = new EditorView({
    parent: pai,
    doc: novo,
    extensions: [
      EditorState.readOnly.of(true),
      numerosAntigos(original),
      lineNumbers(),
      keymap.of([{ key: 'Mod-a', run: selectAll }]),
      syntaxHighlighting(defaultHighlightStyle),
      lingua.of([]),
      vistaInteira.of(fusao(false)),
      botoes,
    ],
  })
  // A linguagem carrega depois: o texto aparece primeiro.
  const nome = d.nome.split('/').pop().replace(/\.lock$/, '.toml').replace(/\.svelte$/, '.html')
  LanguageDescription.matchFilename(languages, nome)
    ?.load()
    // As linhas removidas são um widget já desenhado: só ganham cor se a fusão for refeita.
    .then((l) => view.dispatch({ effects: [lingua.reconfigure(l), vistaInteira.reconfigure(fusao(false))] }))
  view.inteiro = () => view.dispatch({ effects: vistaInteira.reconfigure(fusao(true)) })
  return view
}

let view
window.cm = { criar, obter: () => view, getChunks }

correr('codemirror-merge', {
  abrir(d) {
    view = criar(document.getElementById('vista'), d)
  },
  // Num ficheiro apagado só há um bloco removido, e a biblioteca não dá cores aos de mais de 3000 caracteres.
  semCores: (d) => d.novo === '' && d.antigo.length > 3000,
  inteiro: () => view.inteiro(),
  temTexto: () => !!document.querySelector('.cm-line, .cm-deletedChunk'),
  temCores: () => !!document.querySelector('.cm-line span[class], .cm-deletedLine span[class]'),
  estaInteiro: () => !document.querySelector('.cm-collapsedLines'),
})
