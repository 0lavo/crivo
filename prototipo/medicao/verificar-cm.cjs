// Compara o que o CodeMirror desenha, linha a linha, com o ficheiro antigo, o novo e o patch do Git.
// Uso: node medicao/verificar-cm.cjs <caminho do playwright-core>   (precisa de public/dados.js e de portatil/)
const { chromium } = require(process.argv[2])
const { execFileSync } = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const raiz = path.resolve(__dirname, '..')
const t = fs.readFileSync(path.join(raiz, 'public/dados.js'), 'utf8')
const reais = JSON.parse(t.slice(t.indexOf('=') + 1)).flatMap((p) => p.ficheiros.filter((f) => !f.binario))

// Casos-limite, com o patch feito pelo Git.
const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'crivo-casos-'))
function caso(nome, antigo, novo) {
  const a = path.join(pasta, 'a'), b = path.join(pasta, 'b')
  fs.writeFileSync(a, antigo)
  fs.writeFileSync(b, novo)
  let patch = ''
  try {
    execFileSync('git', ['diff', '--no-index', '--no-color', a, b], { encoding: 'utf8' })
  } catch (e) {
    patch = e.stdout
  }
  return { nome: `caso: ${nome}.txt`, antigoNome: `${nome}.txt`, antigo, novo, patch }
}
const n = (quantas, p = 'linha') => Array.from({ length: quantas }, (_, i) => `${p} ${i + 1}`).join('\n') + '\n'
const casos = [
  caso('acrescenta no fim', n(10), n(10) + 'nova\n'),
  caso('remove a última', n(10), n(9)),
  caso('muda a última', n(10), n(9) + 'outra\n'),
  caso('muda a primeira', n(10), n(10).replace('linha 1\n', 'outra\n')),
  caso('ganha fim de linha', 'a\nb\nc', 'a\nb\nc\n'),
  caso('perde fim de linha', 'a\nb\nc\n', 'a\nb\nc'),
  caso('sem fim de linha, muda', 'a\nb\nc', 'a\nb\nd'),
  caso('sem fim de linha, acrescenta', 'a\nb', 'a\nb\nc'),
  caso('linha em branco no fim', 'a\nb\n', 'a\nb\n\n'),
  caso('insere blocos iguais ao seguinte', 'x\n' + '[p]\nb\n\n', 'x\n' + '[p]\na\n\n[p]\nb\n\n'),
  caso('remove um de blocos iguais', 'x\n[p]\na\n\n[p]\nb\n', 'x\n[p]\nb\n'),
  caso('insere no topo um bloco repetido', '[p]\nb\n\nfim\n', '[p]\na\n\n[p]\nb\n\nfim\n'),
  caso('remove no topo um bloco repetido', '[p]\na\n\n[p]\nb\n\nfim\n', '[p]\nb\n\nfim\n'),
  caso('duas mudanças e um branco', 'a\nx\n\ny\nb\n', 'a\nX\n\nY\nb\n'),
  caso('ficheiro novo', '', n(5)),
  caso('ficheiro apagado', n(5), ''),
  caso('fim de linha do Windows', n(5).replace(/\n/g, '\r\n'), n(6).replace(/\n/g, '\r\n')),
  caso('remove mais de 2000 linhas', 'a\n' + n(2500, 'velha') + 'b\n', 'a\nb\n'),
]

;(async () => {
  const browser = await chromium.launch({ channel: 'msedge' })
  const page = await browser.newPage({ viewport: { width: 1600, height: 250000 } })
  const erros = []
  page.on('pageerror', (e) => erros.push(e.message))
  await page.route('http://medir.local/**', (r) => r.fulfill({ path: path.join(raiz, 'portatil', new URL(r.request().url()).pathname) }))
  await page.goto('http://medir.local/cm.html')
  let comErro = 0, curtas = 0
  for (const f of [...reais, ...casos]) {
    const d = { nome: f.nome, antigoNome: f.antigoNome, antigo: f.antigo, novo: f.novo, patch: f.patch }
    const r = await page.evaluate(async (d) => {
      const vista = document.getElementById('vista')
      window.vistaAtual?.destroy()
      vista.textContent = ''
      const view = (window.vistaAtual = window.cm.criar(vista, d))
      const quadros = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 60))))
      const partir = (t) => (t === '' ? [] : t.replace(/\r\n/g, '\n').replace(/\n$/, '').split('\n'))
      const antigo = partir(d.antigo), novo = partir(d.novo)

      // O que o Git diz que mudou: "-12:texto" (número antigo) e "+7:texto" (número novo).
      const git = [], blocoDe = new Map()
      let a = 0, b = 0, dentro = false, blocos = 0
      for (const l of d.patch.replace(/\r\n/g, '\n').split('\n')) {
        const m = l.match(/^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/)
        if (m) [a, b, dentro, blocos] = [+m[1], +m[2], true, blocos + 1]
        else if (!dentro) continue
        else if (l[0] === '-') git.push(`-${a}:${l.slice(1)}`), blocoDe.set(git.at(-1), blocos - 1), a++
        else if (l[0] === '+') git.push(`+${b}:${l.slice(1)}`), blocoDe.set(git.at(-1), blocos - 1), b++
        else if (l[0] === ' ') a++, b++
      }

      const ler = () => {
        const visiveis = (sel) => [...document.querySelectorAll(sel)].filter((e) => e.offsetHeight && getComputedStyle(e).visibility !== 'hidden')
        const mapa = (sel) => new Map(visiveis(`${sel} .cm-gutterElement`).map((e) => [Math.round(e.getBoundingClientRect().top), e.innerText]))
        const antigos = mapa('.cm-antigos'), novos = mapa('.cm-lineNumbers'), sinaisY = mapa('.cm-sinais')
        const perto = (m, y) => m.get(y) ?? m.get(y - 1) ?? m.get(y + 1)
        const linhas = []
        let botoesAntes = 0
        for (const el of document.querySelector('.cm-content').children) {
          if (el.matches('button.bloco')) botoesAntes++
          const y = Math.round(el.getBoundingClientRect().top)
          if (el.classList.contains('cm-fantasma')) continue
          if (el.classList.contains('cm-line')) {
            const sinal = perto(sinaisY, y)
            linhas.push({ texto: el.textContent, antigo: perto(antigos, y), novo: perto(novos, y), sinal, botoesAntes })
          } else if (el.classList.contains('cm-deletedChunk')) {
            const numeros = (perto(antigos, y) ?? '').split('\n')
            const menos = (perto(sinaisY, y) ?? '').split('\n')
            el.querySelectorAll('.cm-deletedLine').forEach((l, i) => linhas.push({ texto: l.textContent, antigo: numeros[i], removida: true, sinal: menos[i], botoesAntes }))
          }
        }
        // De uma linha muito comprida só se desenha o início; o resto aparece ao arrastar para o lado.
        for (const l of linhas) {
          const real = l.removida ? antigo[+l.antigo - 1] : novo[+l.novo - 1]
          if (real?.length > 2000 && real.startsWith(l.texto)) l.texto = real
        }
        return linhas
      }
      const comparar = (linhas) => {
        const falhas = []
        const lados = [
          ['novo', linhas.filter((l) => !l.removida), novo],
          ['antigo', linhas.filter((l) => l.removida || l.antigo), antigo],
        ]
        for (const [lado, vistas, ficheiro] of lados) {
          // Um ficheiro vazio aparece como uma linha vazia, sem contar como linha.
          if (!ficheiro.length && vistas.length === 1 && vistas[0].texto === '') continue
          if (vistas.length !== ficheiro.length) falhas.push(`${lado}: ${vistas.length} linhas, o ficheiro tem ${ficheiro.length}`)
          const i = ficheiro.findIndex((texto, i) => vistas[i]?.texto !== texto || +vistas[i]?.[lado] !== i + 1)
          if (i >= 0) falhas.push(`${lado} linha ${i + 1}: mostra ${JSON.stringify(vistas[i] ?? null)}, devia ser ${JSON.stringify(ficheiro[i])}`)
        }
        return falhas
      }

      // Só blocos: nenhuma alteração do Git pode ficar escondida.
      await quadros()
      const marcadas = (linhas) => [
        ...linhas.filter((l) => l.removida).map((l) => `-${l.antigo}:${l.texto}`),
        ...linhas.filter((l) => !l.removida && !l.antigo && novo.length).map((l) => `+${l.novo}:${l.texto}`),
      ]
      const nosBlocos = new Set(marcadas(ler()))
      const escondidas = git.filter((g) => !nosBlocos.has(g))

      view.inteiro()
      await quadros()
      const botao = document.querySelector('.cm-deletedChunk [role="button"]')
      let fechadas = 0
      if (botao) {
        fechadas = antigo.length - ler().filter((l) => l.removida || l.antigo).length
        botao.click()
        await quadros()
      }
      const linhas = ler()
      const mostradas = marcadas(linhas)
      const semSinal = linhas.filter((l) => (l.removida ? l.sinal !== '−' : !l.antigo && novo.length ? l.sinal !== '+' : l.sinal)).length
      const botoes = document.querySelectorAll('button.bloco').length
      const foraDoBloco = linhas.filter((l) => {
        const chave = l.removida ? `-${l.antigo}:${l.texto}` : `+${l.novo}:${l.texto}`
        return blocoDe.has(chave) && (l.removida || !l.antigo) && blocoDe.get(chave) !== l.botoesAntes
      }).length
      const sobra = [...mostradas]
      const falta = git.filter((g) => {
        const i = sobra.indexOf(g)
        if (i < 0) return true
        sobra.splice(i, 1)
        return false
      })
      return {
        falhas: comparar(linhas), escondidas: escondidas.slice(0, 3), falta: falta.slice(0, 3),
        sobra: sobra.slice(0, 6), soCurtas: sobra.every((s) => s.slice(s.indexOf(':') + 1).length <= 2), fechadas,
        semSinal, foraDoBloco, botoesAMais: botoes - blocos,
      }
    }, d)
    const erro = r.falhas.length || r.falta.length || r.escondidas.length || (r.sobra.length && !r.soCurtas) || r.semSinal || r.foraDoBloco || r.botoesAMais
    if (erro) comErro++
    if (erro || r.sobra.length || r.fechadas) {
      console.log(erro ? 'ERRO' : 'nota', f.nome, JSON.stringify(Object.fromEntries(Object.entries(r).filter(([k, v]) => (Array.isArray(v) ? v.length : v && k !== 'soCurtas')))))
      if (!erro && r.sobra.length) curtas++
    }
  }
  console.log(`\n${reais.length} ficheiros reais + ${casos.length} casos-limite: ${comErro} com erro, ${curtas} com linhas curtas inalteradas mostradas como alteradas (limite conhecido). Erros de página: ${erros.length}`)
  fs.rmSync(pasta, { recursive: true, force: true })
  await browser.close()
})()
