<!-- The "Comment" button on a selection, and the card it opens. -->
<script lang="ts">
  import { tick } from "svelte";

  type Props = {
    /** What the open box is about, such as "Lines 3-4"; nothing while it is closed. */
    about?: string;
    /** Something is selected: the button that opens the box is offered. */
    offered: boolean;
    /** The agent it is pasted into. */
    to: string;
    /** Why it cannot be pasted now; nothing when it can. */
    blocked?: string;
    draft: string;
    /** Opens on the selection. */
    onopen: () => void;
    /** `false` if the agent was not ready to take it. */
    onpaste: () => boolean;
    onclose: () => void;
  };
  let { about, offered, to, blocked, draft = $bindable(), onopen, onpaste, onclose }: Props = $props();

  const id = $props.id();
  let note = $state<HTMLTextAreaElement>();
  let refused = $state(false);
  /** Enter went down: it pastes once released, so that held down it cannot reach the agent. */
  let entered = false;

  /** Enter, in the box or on "Paste". */
  function down(event: KeyboardEvent) {
    event.preventDefault();
    entered ||= !event.repeat;
  }

  function up(event: KeyboardEvent) {
    if (event.key !== "Enter" || !entered) return;
    entered = false;
    send();
  }

  export async function focus() {
    refused = false;
    await tick();
    note?.focus();
  }

  function send() {
    if (!draft.trim() || blocked) return;
    refused = !onpaste();
  }
</script>

{#if about !== undefined}
  <div class="anchor">
    <form
      class="comment"
      aria-label="Comment for {to}"
      onsubmit={(event) => {
        event.preventDefault();
        send();
      }}
    >
      <label for={id}>{about}</label>
      <textarea
        {id}
        bind:this={note}
        bind:value={draft}
        placeholder="What should {to} change?"
        onkeydown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            onclose();
          } else if (event.key === "Enter" && !event.shiftKey && !event.isComposing) down(event);
        }}
        onkeyup={up}
      ></textarea>
      <div class="actions">
        <span role="status">
          {blocked ?? (refused ? `${to} is not ready for it yet.` : "Enter pastes it; Enter again sends it.")}
        </span>
        <button type="button" onclick={onclose}>Cancel</button>
        <button
          class="primary"
          disabled={Boolean(blocked) || !draft.trim()}
          onkeydown={(event) => event.key === "Enter" && down(event)}
          onkeyup={up}>Paste</button
        >
      </div>
    </form>
  </div>
{:else if offered}
  <div class="anchor">
    <!-- Pressed with the mouse, it must not take the selection away first. -->
    <button
      class="ask"
      aria-keyshortcuts="c"
      disabled={Boolean(blocked)}
      title={blocked}
      onpointerdown={(event) => event.preventDefault()}
      onclick={onopen}>Comment <kbd aria-hidden="true">C</kbd></button
    >
  </div>
{/if}

<style>
  .anchor {
    position: relative;
    z-index: 5;
    height: 0;
  }

  .ask,
  .comment {
    position: absolute;
    top: 4px;
    right: 20px;
  }

  /* Under the search, when both are open. */
  :global(.anchor) + .anchor > * {
    top: 52px;
  }

  .ask {
    height: 30px;
    padding: 0 12px;
    background: var(--open-file);
  }

  .comment {
    width: min(460px, calc(100% - 40px));
    border: 1px solid var(--separator);
    border-radius: 10px;
    background: var(--open-file);
  }

  .comment:has(textarea:focus) {
    border-color: var(--dimmed);
  }

  .comment label {
    display: block;
    overflow: hidden;
    padding: 8px 12px 0;
    color: var(--secondary);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* No frame of its own: the card is it, and the caret says where the keyboard is. */
  .comment textarea {
    display: block;
    field-sizing: content;
    box-sizing: border-box;
    width: 100%;
    min-height: 3lh;
    max-height: 12lh;
    padding: 6px 12px;
    border: 0;
    outline: none;
    resize: none;
    background: transparent;
    color: var(--text);
    font: 14px/1.5 "IBM Plex Sans", sans-serif;
  }

  .actions {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 8px 8px 12px;
  }

  .actions span {
    flex: 1;
    color: var(--secondary);
  }

  .comment button {
    height: 30px;
    padding: 0 12px;
  }
</style>
