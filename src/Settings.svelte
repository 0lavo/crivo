<!-- What can be changed, in the middle of the window. Esc and a click outside close it. -->
<script lang="ts">
  import { loadAutoPlan, saveAutoPlan } from "./autoplan";
  import Icon from "./Icon.svelte";
  import { beep, sizes, tabWidths, type Settings } from "./settings";
  import { applyTheme, loadTheme, type Theme } from "./theme";

  let { settings = $bindable() }: { settings: Settings } = $props();

  let theme = $state(loadTheme());
  let autoPlan = $state(loadAutoPlan(localStorage));
  const themes: [Theme, string][] = [
    ["system", "System"],
    ["dark", "Dark"],
    ["light", "Light"],
  ];
  const textSizes = [
    ["codeSize", "Code text size"],
    ["terminalSize", "Terminal text size"],
  ] as const;
  const [smallest, largest] = [sizes[0], sizes[sizes.length - 1]];

  /** At an end the button stays enabled, so that it keeps the focus of the keyboard. */
  function resize(key: (typeof textSizes)[number][0], by: number) {
    const size = settings[key] + by;
    if (sizes.includes(size)) settings[key] = size;
  }
</script>

<!-- Takes the focus of a click on nothing inside it, so that the keys of the review still do nothing. -->
<!-- So that the keys of the review do nothing behind it, and no button opens looking chosen. -->
<!-- svelte-ignore a11y_autofocus -->
<div id="settings" popover tabindex="-1" autofocus aria-labelledby="settings-title">
  <header>
    <h2 id="settings-title">Settings</h2>
    <button class="quiet close" aria-label="Close" title="Close (Esc)" popovertarget="settings" popovertargetaction="hide">
      <Icon name="close" />
    </button>
  </header>

  <h3>Appearance</h3>
  <div class="row" role="radiogroup" aria-labelledby="theme-name">
    <span id="theme-name">Theme</span>
    <div class="segments">
      {#each themes as [value, label] (value)}
        <label><input type="radio" name="theme" {value} bind:group={theme} onchange={() => applyTheme(value)} />{label}</label>
      {/each}
    </div>
  </div>
  {#each textSizes as [key, label] (key)}
    <div class="row" role="group" aria-label={label}>
      <span>{label}</span>
      <div class="stepper">
        <button aria-label="Smaller" aria-disabled={settings[key] <= smallest} onclick={() => resize(key, -1)}>−</button>
        <output>{settings[key]}</output>
        <button aria-label="Larger" aria-disabled={settings[key] >= largest} onclick={() => resize(key, 1)}>+</button>
      </div>
    </div>
  {/each}
  <div class="row" role="radiogroup" aria-labelledby="tab-name">
    <span id="tab-name">Tab width</span>
    <div class="segments">
      {#each tabWidths as value (value)}
        <label><input type="radio" name="tab-width" {value} bind:group={settings.tabWidth} />{value}</label>
      {/each}
    </div>
  </div>

  <h3>Claude Code</h3>
  <label class="row">
    <span>
      <span id="auto-plan-name">Automatic plan</span>
      <small id="auto-plan">Asks it for the plan and reading order. From the next session.</small>
    </span>
    <input
      type="checkbox"
      role="switch"
      bind:checked={autoPlan}
      onchange={() => saveAutoPlan(localStorage, autoPlan)}
      aria-labelledby="auto-plan-name"
      aria-describedby="auto-plan"
    />
  </label>
  <div role="group" aria-labelledby="attention">
    <p id="attention">When it needs you and Crivo is not in front</p>
    <label class="row">Flash in the taskbar<input type="checkbox" role="switch" bind:checked={settings.flash} /></label>
    <label class="row">
      <!-- Heard as it is turned on, so that it is known. -->
      Play a sound<input type="checkbox" role="switch" bind:checked={settings.sound} onchange={() => settings.sound && beep()} />
    </label>
  </div>
</div>

<style>
  /* The browser centres it. */
  #settings {
    box-sizing: border-box;
    width: min(500px, 90vw);
    max-height: 90vh;
    padding: 16px 24px 16px;
    border: 1px solid var(--separator);
    border-radius: 9px;
    background: var(--sheet);
    color: var(--text);
  }

  #settings::backdrop {
    background: #0008;
  }

  header,
  .row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 24px;
  }

  h2,
  h3 {
    margin: 0;
    font-weight: normal;
  }

  h2 {
    font-size: 17px;
  }

  .close {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 30px;
    height: 30px;
    margin-right: -8px;
    padding: 0;
  }

  h3,
  p {
    color: var(--secondary);
    font-size: 13px;
  }

  h3 {
    margin-top: 12px;
    padding: 12px 0 4px;
    border-top: 1px solid var(--separator);
  }

  p {
    margin: 14px 0 0;
  }

  #settings:focus-visible {
    outline: none;
  }

  .row {
    min-height: 44px;
    font-size: 14px;
  }

  small {
    display: block;
    color: var(--secondary);
    font-size: 13px;
  }

  .segments,
  .stepper {
    display: flex;
    flex: none;
    align-items: center;
    gap: 2px;
    padding: 2px;
    border: 1px solid var(--separator);
    border-radius: 8px;
    background: var(--background);
  }

  .segments label {
    position: relative;
    min-width: 40px;
    padding: 0 12px;
    border-radius: 6px;
    color: var(--secondary);
    line-height: 26px;
    text-align: center;
    cursor: pointer;
  }

  /* The radio covers its label, unseen: the arrows and the Tab key still reach it. */
  .segments input {
    position: absolute;
    inset: 0;
    margin: 0;
    opacity: 0;
    cursor: pointer;
  }

  .segments label:has(:checked) {
    background: var(--chosen);
    box-shadow: inset 0 0 0 1px var(--route);
    color: var(--text);
  }

  .segments label:has(:focus-visible) {
    outline: 2px solid var(--text);
  }

  .stepper button {
    width: 32px;
    height: 26px;
    padding: 0;
    border: none;
    background: none;
    font-size: 16px;
  }

  .stepper button:hover {
    background: var(--chosen);
  }

  .stepper button[aria-disabled="true"] {
    background: none;
    color: var(--route);
    cursor: default;
  }

  output {
    min-width: 32px;
    font-family: "IBM Plex Mono", monospace;
    text-align: center;
  }

  [role="switch"] {
    position: relative;
    flex: none;
    width: 36px;
    height: 20px;
    margin: 0;
    border: 1px solid var(--dimmed);
    border-radius: 10px;
    appearance: none;
    background: var(--background);
    cursor: pointer;
  }

  [role="switch"]::before {
    content: "";
    position: absolute;
    top: 3px;
    left: 3px;
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: var(--dimmed);
  }

  [role="switch"]:checked {
    border-color: var(--text);
    background: var(--text);
  }

  [role="switch"]:checked::before {
    background: var(--sheet);
    translate: 16px;
  }

  [role="switch"]:focus-visible {
    outline-offset: 2px;
  }

  @media (prefers-reduced-motion: no-preference) {
    [role="switch"]::before {
      transition: translate 0.15s;
    }
  }
</style>
