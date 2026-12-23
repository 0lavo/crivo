import { highlighter } from '@git-diff-view/svelte'

const outras = { lock: 'toml', svelte: 'xml' }

// Sem uma linguagem registada a biblioteca adivinha-a (highlightAuto), o que leva segundos em ficheiros grandes.
export function linguagem(nome) {
  const fim = nome.split('/').pop().split('.').pop().toLowerCase()
  const l = outras[fim] ?? fim
  return highlighter.hasRegisteredCurrentLang(l) ? l : 'txt'
}
