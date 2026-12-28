<!-- "Aa": the size, width and letter of formatted Markdown. Ctrl + scroll over the text does the size. -->
<script module lang="ts">
  import { fonts, loadLook, lookStyles, saveLook, sizes, stepSize, usual, widths, type Look } from "./look";

  let look = $state.raw(loadLook(localStorage));

  function apply() {
    for (const [name, value] of Object.entries(lookStyles(look))) {
      document.documentElement.style.setProperty(name, value);
    }
  }
  apply();

  function choose(patch: Partial<Look>) {
    look = { ...look, ...patch };
    apply();
    saveLook(localStorage, look);
  }

  const zoom = (by: 1 | -1) => choose({ size: stepSize(look.size, by) });

  // Not passive: over the text, the window must not zoom as well.
  addEventListener(
    "wheel",
    (event) => {
      if (!event.ctrlKey || !event.deltaY || !(event.target as Element).closest?.(".reading")) return;
      event.preventDefault();
      zoom(event.deltaY < 0 ? 1 : -1);
    },
    { passive: false },
  );

  const names = <T extends object>(of: T) => Object.keys(of) as (keyof T & string)[];
</script>

<script lang="ts">
  const uid = $props.id();
  const id = `look-${uid}`;
</script>

<button class="aa" popovertarget={id} aria-label="Reading options" title="Reading options" style="anchor-name: --{id}"
  >Aa</button
>
<div {id} class="panel" popover style="position-anchor: --{id}">
  <div class="row" role="group" aria-label="Text size">
    <span>Size</span>
    <button aria-label="Smaller text" disabled={look.size === sizes[0]} onclick={() => zoom(-1)}>A−</button>
    <output>{look.size}%</output>
    <button aria-label="Larger text" disabled={look.size === sizes.at(-1)} onclick={() => zoom(1)}>A+</button>
  </div>
  <div class="row" role="group" aria-label="Width">
    <span>Width</span>
    <div class="segments">
      {#each names(widths) as width (width)}
        <button aria-pressed={look.width === width} onclick={() => choose({ width })}>{width}</button>
      {/each}
    </div>
  </div>
  <div class="row" role="group" aria-label="Font">
    <span>Font</span>
    <div class="segments">
      {#each names(fonts) as font (font)}
        <button aria-pressed={look.font === font} onclick={() => choose({ font })}>{font}</button>
      {/each}
    </div>
  </div>
  <footer>
    <small>Ctrl + scroll changes the size</small>
    <button onclick={() => choose(usual)}>Reset</button>
  </footer>
</div>

<style>
  .aa {
    align-self: center;
    height: 30px;
    padding: 0 12px;
  }

  .panel {
    position: fixed;
    inset: auto;
    top: anchor(bottom);
    right: anchor(right);
    width: 300px;
    margin: 6px 0 0;
    padding: 12px;
    border: 1px solid var(--separator);
    border-radius: 9px;
    background: var(--sheet);
    color: var(--text);
    font: 14px "IBM Plex Sans", sans-serif;
  }

  .row {
    display: flex;
    align-items: center;
    gap: 6px;
    margin-bottom: 8px;
  }

  .row > span {
    width: 52px;
    color: var(--secondary);
  }

  .row > button {
    flex: 1;
    height: 30px;
  }

  .row .segments {
    flex: 1;
  }

  .segments button {
    flex: 1;
    padding: 0;
    text-transform: capitalize;
  }

  output {
    width: 6ch;
    text-align: center;
    font-variant-numeric: tabular-nums;
  }

  footer {
    display: flex;
    justify-content: space-between;
    align-items: center;
    color: var(--dimmed);
  }

  footer button {
    height: 28px;
    padding: 0 10px;
  }
</style>
