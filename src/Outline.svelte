<script lang="ts">
  import { currentSection, inSight } from "./outline";

  /** `page` scrolls and holds the formatted `text`. */
  let { page, text }: { page: HTMLElement; text: string } = $props();

  let headings = $state.raw<HTMLElement[]>([]);
  let current = $state(0);
  let list = $state<HTMLElement>();

  // With more headings than fit, the lit one must not be left out of sight.
  $effect(() => {
    const item = list?.querySelectorAll("li")[current];
    if (list && item) list.scrollTop = inSight(list.scrollTop, list.clientHeight, item.offsetTop, item.offsetHeight);
  });

  /** How far a heading is under the top of what is seen. */
  const below = (heading: HTMLElement) => heading.getBoundingClientRect().top - page.getBoundingClientRect().top;

  $effect(() => {
    text; // Drawn anew, with other headings.
    const found = [...page.querySelectorAll<HTMLElement>("h1, h2, h3")];
    headings = found;
    const follow = () => {
      const atEnd = page.scrollTop > 0 && page.scrollTop + page.clientHeight >= page.scrollHeight - 1;
      current = currentSection(found.map(below), atEnd);
    };
    follow();
    page.addEventListener("scroll", follow);
    return () => page.removeEventListener("scroll", follow);
  });
</script>

{#if headings.length > 1}
  <nav aria-label="Sections" bind:this={list}>
    <ul>
      {#each headings as heading, i (i)}
        <li>
          <!-- Clicked with the mouse, it takes no focus: the list would stay open. -->
          <button
            class={["quiet", heading.tagName.toLowerCase()]}
            aria-current={i === current ? "location" : undefined}
            onpointerdown={(event) => event.preventDefault()}
            onclick={() => (page.scrollTop += below(heading) - 12)}
          >
            <span class="dash" aria-hidden="true"></span><span class="title">{heading.textContent}</span>
          </button>
        </li>
      {/each}
    </ul>
  </nav>
{/if}

<style>
  /* Over the margin of the page; only the dashes until it is pointed at or has the keyboard. */
  nav {
    position: absolute;
    z-index: 4;
    top: 20px;
    left: 8px;
    box-sizing: border-box;
    width: 38px;
    max-height: calc(100% - 40px);
    overflow: hidden auto;
    padding: 4px;
    border: 1px solid transparent;
    border-radius: 8px;
  }

  nav:hover,
  nav:focus-within {
    width: min(300px, calc(100% - 16px));
    border-color: var(--separator);
    background: var(--open-file);
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  button {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    height: 22px;
    padding: 0 6px;
    text-align: left;
    white-space: nowrap;
  }

  /* Shorter for a smaller heading. */
  .dash {
    flex: none;
    width: 16px;
    height: 2px;
    border-radius: 1px;
    background: var(--dimmed);
  }

  .h2 .dash {
    width: 12px;
    margin-right: 4px;
  }

  .h3 .dash {
    width: 8px;
    margin-right: 8px;
  }

  [aria-current] {
    color: var(--text);
  }

  [aria-current] .dash {
    height: 3px;
    background: var(--accent);
  }

  /* Still there to be read out and reached with Tab. */
  .title {
    overflow: hidden;
    text-overflow: ellipsis;
    opacity: 0;
  }

  nav:hover .title,
  nav:focus-within .title {
    opacity: 1;
  }
</style>
