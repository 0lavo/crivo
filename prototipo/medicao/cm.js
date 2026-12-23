// @codemirror/merge com os blocos do Git, dois números de linha, + e −, e um botão por bloco.
import { selectAll } from '@codemirror/commands'
import { LanguageDescription, defaultHighlightStyle, syntaxHighlighting } from '@codemirror/language'
import { languages } from '@codemirror/language-data'
import { Change, Chunk, getChunks, unifiedMergeView } from '@codemirror/merge'
import { Compartment, EditorState, StateField } from '@codemirror/state'
import { Decoration, EditorView, GutterMarker, WidgetType, gutter, keymap, lineNumbers } from '@codemirror/view'
import { correr } from './comum.js'

const semCR = (t) => t.replace(/\r\n/g, '\n')
// Os dois documentos acabam sempre em fim de linha, para os blocos serem intervalos de linhas inteiras.
// A linha vazia que sobra no fim do editor é escondida (cm-fantasma).
const inteiras = (t) => (t === '' || t.endsWith('\n') ? semCR(t) : semCR(t) + '\n')

// Blocos do Git (@@), com as alterações de cada um em índices de linha a começar em 0.
function blocosDoGit(patch) {
  const blocos = []
  let la = 0, lb = 0, aberto = null, bloco
  for (const linha of semCR(patch).split('\n')) {
    const m = linha.match(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/)
    if (m) {
      // Com contagem 0, o Git indica a linha anterior.
      la = +m[1] - (m[2] === '0' ? 0 : 1)
      lb = +m[3] - (m[4] === '0' ? 0 : 1)
      aberto = null
      // Última linha do bloco no ficheiro novo, a contar de 1.
      bloco = { ultima: m[4] === '0' ? +m[3] : +m[3] + +(m[4] ?? 1) - 1, mudancas: [] }
      blocos.push(bloco)
    } else if (!bloco || linha[0] === '\\') continue
    else if (linha[0] === '-' || linha[0] === '+') {
      if (!aberto) bloco.mudancas.push((aberto = { a: la, ateA: la, b: lb, ateB: lb }))
      if (linha[0] === '-') aberto.ateA = ++la
      else aberto.ateB = ++lb
    } else if (linha[0] === ' ') (aberto = null), la++, lb++
  }
  return blocos
}

// Os blocos vão já feitos para a biblioteca: se ela os calcular, muda o sítio às inserções repetidas e junta
// alterações separadas por linhas curtas, e a diff deixa de ser a do Git.
function pedacos(blocos, antigo, novo) {
  const inicio = (doc, i) => doc.line(i + 1).from
  return blocos.flatMap((bloco) =>
    bloco.mudancas.map((m) => {
      const fromA = inicio(antigo, m.a), toA = inicio(antigo, m.ateA), fromB = inicio(novo, m.b), toB = inicio(novo, m.ateB)
      return new Chunk([new Change(0, toA - fromA, 0, toB - fromB)], fromA, toA, fromB, toB)
    }),
  )
}

class Marca extends GutterMarker {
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

const linhasEntre = (doc, de, ate) => (de === ate ? 0 : doc.lineAt(Math.min(ate, doc.length + 1) - 1).number - doc.lineAt(de).number + 1)
const removido = (view, bloco) => getChunks(view.state)?.chunks.find((c) => c.fromB === bloco.from && c.toA > c.fromA)

// Número antigo de cada linha; nas removidas, os números ficam empilhados junto ao widget.
function numerosAntigos(original) {
  return gutter({
    class: 'cm-antigos',
    lineMarker(view, linha) {
      const info = getChunks(view.state)
      if (!info || linha.from === view.state.doc.length) return null
      let desvio = 0
      for (const c of info.chunks) {
        if (linha.from < c.fromB) break
        if (linha.from < c.toB) return null
        desvio += linhasEntre(original, c.fromA, c.toA) - linhasEntre(view.state.doc, c.fromB, c.toB)
      }
      return new Marca(String(view.state.doc.lineAt(linha.from).number + desvio))
    },
    widgetMarker(view, _widget, bloco) {
      const c = removido(view, bloco)
      if (!c) return null
      const primeira = original.lineAt(c.fromA).number
      return new Marca(Array.from({ length: linhasEntre(original, c.fromA, c.toA) }, (_, i) => primeira + i).join('\n'))
    },
  })
}

function sinais(original) {
  return gutter({
    class: 'cm-sinais',
    lineMarker(view, linha) {
      const mudada = view.state.doc.length && getChunks(view.state)?.chunks.some((c) => linha.from >= c.fromB && linha.from < c.toB)
      return mudada ? new Marca('+') : null
    },
    widgetMarker(view, _widget, bloco) {
      const c = removido(view, bloco)
      return c ? new Marca(Array(linhasEntre(original, c.fromA, c.toA)).fill('−').join('\n')) : null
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

// Um botão por bloco do Git, mesmo que o CodeMirror junte alterações.
function botoes(blocos) {
  const criar = (state) =>
    Decoration.set(
      blocos.map((bloco, i) => {
        const widget = new Botao(i + 1)
        // No fim do ficheiro, o botão vai depois das linhas removidas que lá estejam.
        if (bloco.ultima >= state.doc.lines - 1) return Decoration.widget({ widget, block: true, side: 0 }).range(state.doc.length)
        return Decoration.widget({ widget, block: true, side: 1 }).range(state.doc.line(Math.max(1, bloco.ultima)).to)
      }),
      true,
    )
  return StateField.define({
    create: criar,
    update: (v, tr) => (tr.docChanged ? criar(tr.state) : v),
    provide: (f) => EditorView.decorations.from(f),
  })
}

const fantasma = StateField.define({
  create: (state) => Decoration.set([Decoration.line({ class: 'cm-fantasma' }).range(state.doc.line(state.doc.lines).from)]),
  update: (v) => v,
  provide: (f) => EditorView.decorations.from(f),
})

const aspeto = EditorView.theme({
  '.cm-content, .cm-gutters': { fontFamily: 'Menlo, Consolas, monospace', fontSize: '14px' },
  '.cm-content > .cm-line.cm-fantasma': { height: '0', lineHeight: '0', overflow: 'hidden', padding: '0' },
})

export function criar(pai, d) {
  const antigo = inteiras(d.antigo), novo = inteiras(d.novo)
  const original = EditorState.create({ doc: antigo }).doc
  const blocos = blocosDoGit(d.patch)
  const depois = EditorState.create({ doc: novo }).doc
  const lingua = new Compartment()
  const vista = new Compartment()
  let inteiro = false
  const fusao = () => {
    const extensoes = unifiedMergeView({
      original: antigo,
      mergeControls: false,
      highlightChanges: false,
      ...(inteiro ? {} : { collapseUnchanged: { margin: 3, minSize: 4 } }),
    })
    // shortcut: acima de 2000 linhas removidas a biblioteca (6.13.0) mostra texto errado e ignora a opção que
    // o desliga: muda-se o valor já criado. Tirar quando for corrigido nela.
    for (const e of extensoes) if (e.value?.deletedChunkMaxLines) e.value.deletedChunkMaxLines = Infinity
    // A última extensão é o campo dos blocos (não é exportado): arranca com os do Git. Objetos novos de cada vez,
    // porque a biblioteca guarda o desenho das linhas removidas por bloco, mesmo sem cores.
    extensoes.push(extensoes.pop()[0].init(() => pedacos(blocos, original, depois)))
    return extensoes
  }
  const view = new EditorView({
    parent: pai,
    doc: novo,
    extensions: [
      EditorState.readOnly.of(true),
      aspeto,
      numerosAntigos(original),
      lineNumbers({ formatNumber: (n, state) => (n === state.doc.lines ? '' : String(n)) }),
      sinais(original),
      keymap.of([{ key: 'Mod-a', run: selectAll }]),
      syntaxHighlighting(defaultHighlightStyle),
      lingua.of([]),
      vista.of(fusao()),
      botoes(blocos),
      fantasma,
    ],
  })
  // A linguagem carrega depois: o texto aparece primeiro.
  const nome = d.nome.split('/').pop().replace(/\.lock$/, '.toml').replace(/\.svelte$/, '.html')
  LanguageDescription.matchFilename(languages, nome)
    ?.load()
    // As linhas removidas são um widget já desenhado: só ganham cor se a fusão for refeita.
    .then((l) => view.dom.isConnected && view.dispatch({ effects: [lingua.reconfigure(l), vista.reconfigure(fusao())] }))
  view.inteiro = (valor = true) => {
    inteiro = valor
    view.dispatch({ effects: vista.reconfigure(fusao()) })
  }
  return view
}

let view
window.cm = { criar }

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
