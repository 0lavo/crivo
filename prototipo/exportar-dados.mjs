// Gera public/dados.js com os blocos calculados pelo Git desde o merge-base.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const PRS = [['0lavo', 'claude-config', 1], ['tauri-apps', 'tauri', 7535]]
const aqui = (p) => fileURLToPath(new URL(p, import.meta.url))
const run = (cmd, args, input) =>
  execFileSync(cmd, args, { encoding: 'utf8', maxBuffer: 1 << 28, input })

mkdirSync(aqui('.repos'), { recursive: true })
mkdirSync(aqui('public'), { recursive: true })

const prs = PRS.map(([dono, repo, n]) => {
  const dir = aqui(`.repos/${repo}.git`)
  if (!existsSync(dir)) run('gh', ['repo', 'clone', `${dono}/${repo}`, dir, '--', '--bare', '--filter=blob:none'])
  const git = (...args) => run('git', ['-C', dir, ...args])
  const pr = JSON.parse(run('gh', ['pr', 'view', `${n}`, '-R', `${dono}/${repo}`, '--json', 'title,baseRefOid,headRefOid']))
  git('fetch', '-q', 'origin', `refs/pull/${n}/head`)
  const base = git('merge-base', pr.baseRefOid, pr.headRefOid).trim()

  const diff = (...args) =>
    git('diff', '-M', '--no-color', '--no-ext-diff', '--no-textconv', '--src-prefix=a/', '--dst-prefix=b/', ...args)
  // -z: "A\0nome\0" ou "R090\0antigo\0novo\0"
  const estados = diff('--name-status', '-z', base, pr.headRefOid).split('\0')
  const contagens = (algoritmo) => {
    const campos = diff('--numstat', '-z', `--diff-algorithm=${algoritmo}`, base, pr.headRefOid).split('\0')
    const mapa = {}
    for (let i = 0; i < campos.length - 1; i++) {
      const [mais, menos, caminho] = campos[i].split('\t')
      const nome = caminho || campos[(i += 2)] // renomeado: vêm dois campos a seguir
      mapa[nome] = mais === '-' ? null : [+mais, +menos]
    }
    return mapa
  }
  const numstat = contagens('myers')
  const github = Object.fromEntries(
    run('gh', ['api', `repos/${dono}/${repo}/pulls/${n}/files`, '--paginate', '-q', '.[] | [.filename, .additions, .deletions] | @tsv'])
      .trim().split('\n').map((l) => l.split('\t')).map(([f, a, d]) => [f, [+a, +d]]),
  )

  const ficheiros = []
  for (let i = 0; i < estados.length - 1; ) {
    const estado = estados[i++][0]
    const antigoNome = estados[i++]
    const nome = estado === 'R' || estado === 'C' ? estados[i++] : antigoNome
    const binario = numstat[nome] === null
    const antigo = estado === 'A' || binario ? '' : git('show', `${base}:${antigoNome}`)
    const novo = estado === 'D' || binario ? '' : git('show', `${pr.headRefOid}:${nome}`)
    const patch = diff(base, pr.headRefOid, '--', antigoNome, nome)

    // 2.ª versão para testar a substituição: 3 linhas novas no topo, diff também feita pelo Git.
    let patchV2 = null
    let novoV2 = null
    if (!binario && estado !== 'D') {
      novoV2 = '// linha acrescentada 1\n// linha acrescentada 2\n// linha acrescentada 3\n' + novo
      const blob = (texto) => run('git', ['-C', dir, 'hash-object', '-w', '--no-filters', '--stdin'], texto).trim()
      patchV2 = diff(blob(antigo), blob(novoV2))
    }
    ficheiros.push({ nome, antigoNome, estado, binario, antigo, novo, patch, novoV2, patchV2, numstat: numstat[nome], github: github[nome] })
  }

  const diferentes = ficheiros.filter((f) => !f.binario && `${f.numstat}` !== `${f.github}`)
  console.log(`${repo} #${n}: ${ficheiros.length} ficheiros (GitHub: ${Object.keys(github).length}), merge-base ${base.slice(0, 8)}`)
  console.log(`  diferenças numstat vs GitHub: ${diferentes.length}`)
  if (diferentes.length) {
    const outros = Object.fromEntries(['minimal', 'patience', 'histogram'].map((a) => [a, contagens(a)]))
    for (const f of diferentes) {
      const iguais = Object.keys(outros).filter((a) => `${outros[a][f.nome]}` === `${f.github}`)
      console.log(`  ${f.nome}: git ${f.numstat} | GitHub ${f.github} | bate com: ${iguais.join(', ') || 'nenhum algoritmo'}`)
    }
  }
  return { nome: `${repo} #${n}`, ficheiros }
})

writeFileSync(aqui('public/dados.js'), `window.DADOS = ${JSON.stringify(prs)}\n`)
