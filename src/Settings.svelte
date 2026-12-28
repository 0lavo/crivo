<!-- What can be changed, in the middle of the window. Esc and a click outside close it. -->
<script lang="ts">
  import { loadAutoPlan, saveAutoPlan } from "./autoplan";
  import { beep, sizes, tabWidths, type Settings } from "./settings";
  import { accents, applyAccent, applyTheme, loadAccent, loadTheme, type Theme } from "./theme";

  let { settings = $bindable() }: { settings: Settings } = $props();

  let theme = $state(loadTheme());
  let accent = $state(loadAccent());
  const accentNames = { grain: "Grain", sky: "Sky", mint: "Mint", warm: "Warm mono" };
  let autoPlan = $state(loadAutoPlan(localStorage));
  const themes: [Theme, string][] = [
    ["system", "System"],
    ["dark", "Dark"],
    ["light", "Light"],
  ];
  const numbers = [
    ["codeSize", "Code text size", sizes],
    ["terminalSize", "Terminal text size", sizes],
    ["tabWidth", "Tab width", tabWidths],
  ] as const;
</script>

<!-- Takes the focus of a click on nothing inside it, so that the keys of the review still do nothing. -->
<div id="settings" popover tabindex="-1" aria-labelledby="settings-title">
  <header>
    <h2 id="settings-title">Settings</h2>
    <!-- So that the keys of the review do nothing behind it. -->
    <!-- svelte-ignore a11y_autofocus -->
    <button autofocus popovertarget="settings" popovertargetaction="hide">Close</button>
  </header>

  <h3>Appearance</h3>
  <fieldset class="row">
    <legend>Theme</legend>
    {#each themes as [value, label] (value)}
      <label><input type="radio" name="theme" {value} bind:group={theme} onchange={() => applyTheme(value)} />{label}</label>
    {/each}
  </fieldset>
  <fieldset class="row">
    <legend>Accent</legend>
    {#each accents as value (value)}
      <label><input type="radio" name="accent" {value} bind:group={accent} onchange={() => applyAccent(value)} />{accentNames[value]}</label>
    {/each}
  </fieldset>
  {#each numbers as [key, label, offered] (key)}
    <label class="choice">
      {label}
      <select bind:value={settings[key]}>
        {#each offered as value (value)}<option {value}>{value}</option>{/each}
      </select>
    </label>
  {/each}

  <h3>Claude Code</h3>
  <label>
    <input type="checkbox" bind:checked={autoPlan} onchange={() => saveAutoPlan(localStorage, autoPlan)} aria-describedby="auto-plan" />
    Automatic plan
  </label>
  <p id="auto-plan">Asks it for the plan and reading order. From the next session.</p>
  <fieldset>
    <legend>When it needs you and Crivo is not in front</legend>
    <label><input type="checkbox" bind:checked={settings.flash} />Flash in the taskbar</label>
    <label>
      <!-- Heard as it is turned on, so that it is known. -->
      <input type="checkbox" bind:checked={settings.sound} onchange={() => settings.sound && beep()} />Play a sound
    </label>
  </fieldset>
</div>

<style>
  /* The browser centres it. */
  #settings {
    width: min(440px, 90vw);
    padding: 16px 24px 20px;
    border: 1px solid var(--separator);
    border-radius: 9px;
    background: var(--sheet);
    color: var(--text);
  }

  #settings::backdrop {
    background: #0008;
  }

  header,
  .choice {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
  }

  h2,
  h3 {
    margin: 0;
    font-weight: normal;
  }

  h2 {
    font-size: 17px;
  }

  h3 {
    margin: 16px 0 8px;
    padding-top: 12px;
    border-top: 1px solid var(--separator);
    color: var(--secondary);
    font-size: 14px;
  }

  fieldset {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin: 0;
    padding: 0;
    border: none;
  }

  legend {
    padding: 0 0 8px;
  }

  .row {
    flex-direction: row;
    gap: 16px;
    margin-bottom: 4px;
  }

  label {
    display: flex;
    gap: 8px;
    min-height: 28px;
    align-items: center;
  }

  input {
    accent-color: var(--text);
  }

  select {
    min-width: 72px;
    padding: 4px 8px;
    border: 1px solid var(--separator);
    border-radius: 6px;
    background: var(--background);
    color: inherit;
    font: inherit;
  }

  p {
    margin: 0 0 12px;
    color: var(--secondary);
    font-size: 13px;
  }
</style>
