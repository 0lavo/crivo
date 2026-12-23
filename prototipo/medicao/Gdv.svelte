<script>
  import { DiffModeEnum, DiffView, highlighter } from '@git-diff-view/svelte'
  import '@git-diff-view/svelte/styles/diff-view.css'
  import { flushSync } from 'svelte'
  import { linguagem } from '../src/linguagem.js'

  highlighter.setMaxLineToIgnoreSyntax(20000)

  let dados = $state.raw(null)
  let cores = $state(true)
  let diffFile

  export function abrir(d, comCores) {
    cores = comCores
    dados = {
      oldFile: { fileName: d.antigoNome, content: d.antigo, fileLang: linguagem(d.antigoNome) },
      newFile: { fileName: d.nome, content: d.novo, fileLang: linguagem(d.nome) },
      hunks: [d.patch],
    }
    flushSync()
  }
  export function colorir() {
    cores = true
    flushSync()
  }
  export function inteiro() {
    diffFile.onAllExpand('unified')
    flushSync()
  }
</script>

{#if dados}
  {#key dados}
    <DiffView data={dados} diffViewMode={DiffModeEnum.Unified} diffViewHighlight={cores} onDiffFileCreated={(d) => (diffFile = d)} />
  {/key}
{/if}
