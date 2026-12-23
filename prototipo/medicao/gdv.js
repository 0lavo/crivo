import { mount } from 'svelte'
import { correr, modo } from './comum.js'
import Gdv from './Gdv.svelte'

const vista = mount(Gdv, { target: document.getElementById('vista') })
const linhas = () => document.querySelectorAll('tr[data-state="diff"], tr[data-state="plain"]').length
let total = 0

correr('git-diff-view', {
  abrir(d) {
    total = d.linhas
    vista.abrir(d, modo !== 'depois')
  },
  colorir: () => vista.colorir(),
  inteiro: () => vista.inteiro(),
  temTexto: () => linhas() > 0,
  temCores: () => !!document.querySelector('.diff-line-syntax-raw [class*="hljs"]'),
  estaInteiro: () => linhas() >= total,
})
