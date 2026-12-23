// Medição igual para as três bibliotecas. Cada página abre um ficheiro a frio e envia o resultado.
const params = new URLSearchParams(location.search)
export const modo = params.get('modo') || ''

const quadro = () => new Promise((r) => requestAnimationFrame(r))
const espera = (ms) => new Promise((r) => setTimeout(r, ms))

// Tempo até cada condição estar pintada, e a maior paragem entre dois frames.
export async function observar(acao, condicoes, limite = 30000) {
  await quadro()
  const t0 = performance.now()
  let antes = t0, paragem = 0, fim = Infinity
  const tempos = {}, vistas = new Set()
  const feito = acao()
  for (;;) {
    await quadro()
    const agora = performance.now()
    paragem = Math.max(paragem, agora - antes)
    antes = agora
    for (const [nome, condicao] of Object.entries(condicoes)) {
      if (nome in tempos) continue
      if (vistas.has(nome)) tempos[nome] = Math.round(agora - t0)
      else if (condicao()) vistas.add(nome)
    }
    const todas = Object.keys(tempos).length === Object.keys(condicoes).length
    if (todas && fim === Infinity) fim = agora + 1500
    if (agora > fim || agora - t0 > limite) break
  }
  await feito
  return { ...tempos, paragem: Math.round(paragem) }
}

// shortcut: scroll por programa a 100 px por frame; não mede o arrasto à mão.
async function percorrer() {
  scrollTo(0, 0)
  await espera(500)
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
  return {
    frames: frames.length,
    p95: Math.round(frames[Math.ceil(0.95 * frames.length) - 1]),
    pior: Math.round(frames.at(-1)),
    lentos: +((100 * frames.filter((f) => f > 33.4).length) / frames.length).toFixed(1),
  }
}

async function memoria() {
  globalThis.gc?.()
  await espera(700)
  return (await (await fetch('memoria')).json()).mb
}

export async function correr(lib, adaptador) {
  const f = params.get('f')
  if (!f) return
  const r = { lib, modo, f: +f }
  try {
    const d = await (await fetch(`d/${f}.json`)).json()
    r.nome = d.nome
    await adaptador.preparar?.(d)
    await espera(1000)
    r.memBase = await memoria()
    r.semCores = d.semCores || !!adaptador.semCores?.(d)
    const cores = r.semCores ? {} : { cores: () => adaptador.temCores() }
    r.abrir = await observar(() => adaptador.abrir(d), { texto: () => adaptador.temTexto(), ...(modo === 'depois' ? {} : cores) })
    if (modo === 'depois') r.colorir = await observar(() => adaptador.colorir(), cores)
    r.memAberto = await memoria()
    r.scroll = await percorrer()
    scrollTo(0, 0)
    await espera(500)
    r.inteiro = await observar(() => adaptador.inteiro(), { texto: () => adaptador.estaInteiro() })
    r.memInteiro = await memoria()
    r.scrollInteiro = await percorrer()
  } catch (e) {
    r.erro = String(e?.stack ?? e)
  }
  await fetch('resultado', { method: 'POST', body: JSON.stringify(r) })
}
