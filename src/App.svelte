<script lang="ts">
  import { invoke } from "@tauri-apps/api/core";
  import { open } from "@tauri-apps/plugin-dialog";

  type Repository = { root: string; branch: string };

  let repository = $state<Repository>();
  let error = $state("");
  let busy = $state(false);

  async function openFolder() {
    busy = true;
    try {
      const folder = await open({ directory: true });
      if (folder === null) return;
      repository = undefined;
      error = "";
      repository = await invoke<Repository>("open_repository", { folder });
    } catch (reason) {
      error = String(reason);
    } finally {
      busy = false;
    }
  }
</script>

<main>
  <button onclick={openFolder} disabled={busy}>Open folder</button>
  {#if repository}
    <h1>{repository.branch}</h1>
    <p>{repository.root}</p>
  {:else if error}
    <p role="alert">{error}</p>
  {/if}
</main>
