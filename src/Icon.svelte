<!-- The icons of the buttons, drawn here: one size, one stroke. Decoration only, the button names itself. -->
<script lang="ts">
  const paths = {
    search: "M7 2.5a4.5 4.5 0 1 0 0 9a4.5 4.5 0 1 0 0-9zM10.5 10.5 14 14",
    keyboard: "M3 4h10a1.5 1.5 0 0 1 1.5 1.5V11a1.5 1.5 0 0 1-1.5 1.5H3A1.5 1.5 0 0 1 1.5 11V5.5A1.5 1.5 0 0 1 3 4zM4.5 7h.01M8 7h.01M11.5 7h.01M5 10h6",
    settings: "M2 4.5h6.9M12.1 4.5h1.9M2 11.5h1.9M7.1 11.5h6.9M10.5 2.9a1.6 1.6 0 1 0 0 3.2a1.6 1.6 0 1 0 0-3.2zM5.5 9.9a1.6 1.6 0 1 0 0 3.2a1.6 1.6 0 1 0 0-3.2z",
    folder: "M1.5 4a1 1 0 0 1 1-1H6l1.5 2h6a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1z",
    file: "M4 2h5l3 3v9H4zM6 8h4M6 11h4",
    route: "M4 2a1.5 1.5 0 1 0 0 3a1.5 1.5 0 1 0 0-3zM4 11a1.5 1.5 0 1 0 0 3a1.5 1.5 0 1 0 0-3zM4 5v6M8 3.5h6M8 12.5h6",
    plus: "M8 3v10M3 8h10",
    close: "M4 4l8 8M12 4l-8 8",
  };

  let { name }: { name: keyof typeof paths } = $props();
</script>

<svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true"><path d={paths[name]} /></svg>

<style>
  svg {
    flex: none;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.5;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
</style>
