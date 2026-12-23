<script>
  import { DiffModeEnum, DiffView, highlighter } from '@git-diff-view/svelte'
  import '@git-diff-view/svelte/styles/diff-view.css'
  import { tick } from 'svelte'
  import { linguagem } from './linguagem.js'

  // Por omissão a biblioteca não dá cores a ficheiros com mais de 2000 linhas.
  highlighter.setMaxLineToIgnoreSyntax(20000)

  const prs = window.DADOS ?? []
  let pr = $state(0)
  let indice = $state(0)
  let versao = $state(1)
  let inteiro = $state(false)
  let aviso = $state('')
  let relatorio = $state('')
  let ocupado = $state(false)
  let diffFile, vista

  const ficheiro = $derived(prs[pr]?.ficheiros[indice])
  const patch = $derived(versao === 2 ? ficheiro?.patchV2 : ficheiro?.patch)
  const dados = $derived(
    ficheiro && {
      oldFile: { fileName: ficheiro.antigoNome, content: ficheiro.antigo, fileLang: linguagem(ficheiro.antigoNome) },
      newFile: { fileName: ficheiro.nome, content: versao === 2 ? ficheiro.novoV2 : ficheiro.novo, fileLang: linguagem(ficheiro.nome) },
      hunks: [patch], // a diff é a do Git; a biblioteca não calcula a sua
    },
  )
  const botoes = $derived(fimDosBlocos(patch ?? ''))
  const alteradas = (f) => (f.numstat ? f.numstat[0] + f.numstat[1] : 0)

  // Linhas dos blocos, lidas do patch do Git.
  function linhasDoPatch(texto) {
    const linhas = []
    let antigo, novo, bloco = 0
    for (const linha of texto.split('\n')) {
      const m = linha.match(/^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/)
      if (m) [antigo, novo, bloco] = [+m[1], +m[2], bloco + 1]
      else if (bloco && '+- '.includes(linha[0] || 'x')) {
        const l = { tipo: linha[0], bloco, texto: linha.slice(1).replace(/\r$/, '') }
        if (l.tipo !== '+') l.antigo = antigo++
        if (l.tipo !== '-') l.novo = novo++
        linhas.push(l)
      }
    }
    return linhas
  }

  // Última linha de cada bloco, para pôr o botão a seguir.
  const fimDosBlocos = (texto) => [...new Map(linhasDoPatch(texto).map((l) => [l.bloco, l])).values()]

  // A vista de uma coluna da biblioteca (0.1.8) só mostra o renderExtendLine em linhas escondidas,
  // por isso a linha do botão é posta por fora, no HTML que ela desenha.
  // shortcut: depende de data-line-*-num e da tabela interna; rever a cada versão da biblioteca.
  function porBotoes(no) {
    const fins = botoes
    const por = () => {
      const linhas = { new: new Map(), old: new Map() }
      for (const lado of ['new', 'old'])
        for (const span of no.querySelectorAll(`[data-line-${lado}-num]`))
          linhas[lado].set(+span.textContent, span.closest('tr'))
      const certas = new Set()
      for (const l of fins) {
        const tr = l.novo ? linhas.new.get(l.novo) : linhas.old.get(l.antigo)
        if (!tr) continue
        let extra = tr.nextElementSibling
        if (extra?.dataset.bloco !== `${l.bloco}`) {
          extra = document.createElement('tr')
          extra.className = 'bloco'
          extra.dataset.bloco = l.bloco
          extra.innerHTML = `<td colspan="2"><button type="button">Marcar bloco ${l.bloco} (exemplo)</button></td>`
          extra.querySelector('button').onclick = () => (aviso = `Bloco ${l.bloco}: botão de exemplo.`)
          tr.after(extra)
        }
        certas.add(extra)
      }
      for (const velha of no.querySelectorAll('tr.bloco')) if (!certas.has(velha)) velha.remove()
    }
    const observador = new MutationObserver(por)
    observador.observe(no, { childList: true, subtree: true, characterData: true })
    por()
    return () => observador.disconnect()
  }

  const quadro = () => new Promise((r) => requestAnimationFrame(r))
  const pintado = async () => {
    await tick()
    document.body.offsetHeight // força o layout
    await quadro()
    await new Promise((r) => setTimeout(r))
  }

  function expandir() {
    diffFile?.onAllExpand('unified')
  }

  async function mostrar(p, i, completo = false) {
    indice = -1
    await pintado()
    const t0 = performance.now()
    ;[pr, indice, versao, inteiro, aviso] = [p, i, 1, completo, '']
    await tick()
    if (completo) expandir()
    await pintado()
    return performance.now() - t0
  }

  // Posição: a primeira linha visível com texto, para a voltar a pôr no mesmo sítio.
  const linhasDaVista = () =>
    [...vista.querySelectorAll('tr[data-state="diff"], tr[data-state="plain"]')].map((tr) => ({
      tr,
      texto: tr.querySelector('.diff-line-content-item').textContent,
      numero: +(tr.querySelector('[data-line-new-num]') ?? tr.querySelector('[data-line-old-num]'))?.textContent,
    }))

  async function substituir() {
    const ancora = linhasDaVista().find((l) => l.texto.trim().length > 8 && l.tr.getBoundingClientRect().bottom > 0)
    const topo = ancora?.tr.getBoundingClientRect().top
    versao = versao === 1 ? 2 : 1
    await tick()
    if (inteiro) expandir()
    await pintado()
    const mesma = linhasDaVista()
      .filter((l) => l.texto === ancora?.texto)
      .sort((a, b) => Math.abs(a.numero - ancora.numero) - Math.abs(b.numero - ancora.numero))[0]
    if (mesma) scrollBy(0, mesma.tr.getBoundingClientRect().top - topo)
    aviso = `Versão ${versao}: ${mesma ? 'posição reposta' : 'NÃO foi possível repor a posição'}.`
  }

  const percentil = (ordenados, p) => ordenados[Math.max(0, Math.ceil(p * ordenados.length) - 1)]

  // shortcut: scroll por programa a 100 px por frame; não mede o arrasto à mão.
  async function percorrer() {
    scrollTo(0, 0)
    await pintado()
    const frames = []
    let antes = await quadro()
    let y = -1
    while (scrollY !== y) {
      y = scrollY
      scrollBy(0, 100)
      const agora = await quadro()
      frames.push(agora - antes)
      antes = agora
    }
    frames.sort((a, b) => a - b)
    return { n: frames.length, p95: percentil(frames, 0.95), max: frames.at(-1), lentos: frames.filter((f) => f > 33).length }
  }

  const ms = (v) => `${Math.round(v)} ms`
  const linhaScroll = (nome, s) =>
    `| ${nome} | ${s.n} | ${ms(s.p95)} | ${ms(s.max)} | ${((100 * s.lentos) / s.n).toFixed(1)}% |`
  const cabecalhoScroll = '| ficheiro (inteiro) | frames | p95 | pior frame | frames > 33 ms |\n|---|---|---|---|---|'
  const ambiente = () =>
    `${navigator.userAgent}\nNúcleos: ${navigator.hardwareConcurrency} · janela ${innerWidth}×${innerHeight} · escala ${devicePixelRatio} · ${new Date().toISOString()}`

  async function medirEste() {
    ocupado = true
    const [p, i] = [pr, indice]
    const normal = await mostrar(p, i)
    const completo = await mostrar(p, i, true)
    const scroll = await percorrer()
    relatorio = `${ambiente()}\n\n${ficheiro.nome}\nAbrir: ${ms(normal)} · abrir inteiro: ${ms(completo)}\n\n${cabecalhoScroll}\n${linhaScroll(ficheiro.nome, scroll)}`
    ocupado = false
  }

  async function medirTudo() {
    ocupado = true
    const medidas = []
    for (const [p, { nome, ficheiros }] of prs.entries()) {
      for (const [i, f] of ficheiros.entries()) {
        if (f.binario) continue
        const normal = await mostrar(p, i)
        const completo = await mostrar(p, i, true)
        const linhas = vista.querySelectorAll('tr[data-state="diff"], tr[data-state="plain"]').length
        medidas.push({ p, i, pr: nome, nome: f.nome, alteradas: alteradas(f), linhas, normal, completo })
      }
    }
    const resumo = (rotulo, grupo, campo) => {
      const v = grupo.map((m) => m[campo]).sort((a, b) => a - b)
      const pior = grupo.reduce((a, b) => (b[campo] > a[campo] ? b : a))
      return `| ${rotulo} | ${v.length} | ${ms(percentil(v, 0.5))} | ${ms(percentil(v, 0.95))} | ${ms(pior[campo])} | ${pior.nome} |`
    }
    const pequenos = medidas.filter((m) => m.alteradas <= 500)
    const grandes = medidas.filter((m) => m.alteradas > 500)
    let texto = `${ambiente()}\n\n### Abertura\n| grupo | n | mediana | p95 | pior | pior ficheiro |\n|---|---|---|---|---|---|\n`
    texto += resumo('até 500 alteradas, só blocos', pequenos, 'normal') + '\n'
    texto += resumo('até 500 alteradas, inteiro', pequenos, 'completo') + '\n'
    if (grandes.length) {
      texto += resumo('mais de 500, só blocos', grandes, 'normal') + '\n'
      texto += resumo('mais de 500, inteiro', grandes, 'completo') + '\n'
    }
    const acima = pequenos.filter((m) => m.normal > 200).sort((a, b) => b.normal - a.normal)
    texto += `\nAté 500 alteradas acima de 200 ms (só blocos): ${acima.length} de ${pequenos.length}. ${acima.map((m) => `${m.nome} ${ms(m.normal)}`).join(', ')}\n`
    texto += '\n| maiores | alteradas | linhas | só blocos | inteiro |\n|---|---|---|---|---|\n'
    const maiores = [...medidas].sort((a, b) => b.alteradas - a.alteradas).slice(0, 5)
    const longos = [...medidas].sort((a, b) => b.linhas - a.linhas).slice(0, 5)
    for (const m of new Set([...maiores, ...longos]))
      texto += `| ${m.nome} | ${m.alteradas} | ${m.linhas} | ${ms(m.normal)} | ${ms(m.completo)} |\n`
    texto += `\n### Percorrer\n${cabecalhoScroll}\n`
    for (const m of new Set([...maiores.slice(0, 2), ...longos.slice(0, 3)])) {
      await mostrar(m.p, m.i, true)
      texto += linhaScroll(m.nome, await percorrer()) + '\n'
    }
    relatorio = texto
    ocupado = false
  }

  // Cada linha mostrada tem de ser igual à linha com o mesmo número no ficheiro antigo e/ou novo.
  async function verificar() {
    ocupado = true
    const erros = []
    let ficheiros = 0, linhas = 0
    const partir = (t) => (t === '' ? [] : t.replace(/\n$/, '').split('\n').map((l) => l.replace(/\r$/, '')))
    for (const [p, grupo] of prs.entries()) {
      for (const [i, f] of grupo.ficheiros.entries()) {
        if (f.binario) continue
        await mostrar(p, i, true)
        ficheiros++
        const antigo = partir(f.antigo), novo = partir(f.novo)
        const vistas = { old: new Set(), new: new Set() }
        let mais = 0, menos = 0
        const marcadas = [] // "+12:texto" / "-7:texto", como aparecem no ecrã
        for (const tr of vista.querySelectorAll('tr[data-state="diff"], tr[data-state="plain"]')) {
          linhas++
          const codigo = tr.querySelector('.diff-line-content-raw, .diff-line-syntax-raw')
          const texto = (codigo?.querySelector('[data-template]') ?? codigo)?.textContent.replace(/\r?\n$/, '')
          const operador = tr.querySelector('.diff-line-content-operator').textContent.trim()
          if (operador === '+') mais++
          if (operador === '-') menos++
          if (operador) marcadas.push(`${operador}${tr.querySelector(`[data-line-${operador === '+' ? 'new' : 'old'}-num]`)?.textContent.trim()}:${texto}`)
          for (const [lado, fonte] of [['old', antigo], ['new', novo]]) {
            const n = +tr.querySelector(`[data-line-${lado}-num]`)?.textContent
            if (!n) continue
            vistas[lado].add(n)
            if (fonte[n - 1] !== texto) erros.push(`${f.nome} ${lado}:${n} mostra ${JSON.stringify(texto)}, o ficheiro tem ${JSON.stringify(fonte[n - 1])}`)
          }
        }
        const doGit = linhasDoPatch(f.patch)
          .filter((l) => l.tipo !== ' ')
          .map((l) => `${l.tipo}${l.tipo === '+' ? l.novo : l.antigo}:${l.texto}`)
        if (marcadas.sort().join('\n') !== doGit.sort().join('\n')) erros.push(`${f.nome}: as linhas + e − não são as do patch do Git`)
        const blocos = fimDosBlocos(f.patch).length
        const postos = vista.querySelectorAll('tr.bloco').length
        if (postos !== blocos) erros.push(`${f.nome}: ${postos} botões para ${blocos} blocos`)
        const [a, r] = f.numstat
        if (mais !== a || menos !== r) erros.push(`${f.nome}: mostra +${mais} −${menos}, numstat +${a} −${r}`)
        if (patch && (vistas.old.size !== antigo.length || vistas.new.size !== novo.length))
          erros.push(`${f.nome}: inteiro mostra ${vistas.old.size}/${vistas.new.size} linhas de ${antigo.length}/${novo.length}`)
      }
    }
    relatorio = `Verificados ${ficheiros} ficheiros e ${linhas} linhas. Erros: ${erros.length}\n${erros.slice(0, 50).join('\n')}`
    ocupado = false
  }
</script>

<aside>
  <select bind:value={pr} onchange={() => mostrar(pr, 0)} aria-label="Pull request">
    {#each prs as p, i}<option value={i}>{p.nome}</option>{/each}
  </select>
  <button disabled={ocupado} onclick={() => ((inteiro = true), expandir())}>Ficheiro inteiro</button>
  <button disabled={ocupado || !ficheiro?.patchV2} onclick={substituir}>Substituir dados</button>
  <button disabled={ocupado} onclick={medirEste}>Medir este</button>
  <button disabled={ocupado} onclick={medirTudo}>Medir tudo (uns minutos)</button>
  <button disabled={ocupado} onclick={verificar}>Verificar linhas</button>
  <p role="status">{ocupado ? 'A trabalhar; deixa a janela visível…' : aviso}</p>
  <nav>
    {#each prs[pr]?.ficheiros ?? [] as f, i}
      <button class:atual={i === indice} disabled={ocupado} onclick={() => (mostrar(pr, i), scrollTo(0, 0))}>
        {f.nome} <small>{f.binario ? 'binário' : `+${f.numstat[0]} −${f.numstat[1]}`}</small>
      </button>
    {/each}
  </nav>
</aside>

<main bind:this={vista} {@attach porBotoes}>
  {#if relatorio}
    <textarea readonly rows="16" value={relatorio} aria-label="Medições"></textarea>
    <button onclick={() => (relatorio = '')}>Fechar medições</button>
  {/if}
  {#if !prs.length}
    <p>Falta o dados.js (npm run dados).</p>
  {:else if ficheiro}
    <h2>{ficheiro.nome}</h2>
    {#if ficheiro.binario}
      <p>Ficheiro binário.</p>
    {:else if !patch?.includes('\n@@ ')}
      <p>Sem linhas alteradas.</p>
    {:else}
      {#key `${pr}/${indice}`}
        <DiffView
          data={dados}
          diffViewMode={DiffModeEnum.Unified}
          diffViewHighlight
          onDiffFileCreated={(d) => (diffFile = d)}
        />
      {/key}
    {/if}
  {/if}
</main>

<style>
  :global(body) { margin: 0; font-family: system-ui, sans-serif; }
  aside { position: fixed; inset: 0 auto 0 0; width: 300px; box-sizing: border-box; padding: 8px; overflow: auto; border-right: 1px solid #ccc; background: #fff; z-index: 2; }
  aside > select, aside > button { display: block; width: 100%; margin-bottom: 4px; }
  nav button { display: block; width: 100%; text-align: left; border: 0; background: none; padding: 3px; overflow-wrap: anywhere; cursor: pointer; }
  nav button.atual { background: #dbeafe; }
  main { margin-left: 300px; padding: 0 8px 50vh; }
  textarea { width: 100%; font-family: monospace; }
  :global(tr.bloco td) { padding: 4px 8px; text-align: right; }
</style>
