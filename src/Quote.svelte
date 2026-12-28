<!-- A Comment on a selection of formatted text: the plan, a report or a Preview. -->
<script lang="ts">
  import { untrack } from "svelte";
  import CommentBox from "./CommentBox.svelte";
  import { quoteText, type Draft } from "./comment";

  type Props = {
    /** Only what is selected inside it is offered. */
    page: HTMLElement;
    /** Where the text is, as the agent is told. */
    source: string;
    /** Where its half-written Comment is kept. */
    name: string;
    to: string;
    blocked?: string;
    drafts: Map<string, Draft>;
    /** Pastes it; `false` if the agent was not ready to take it. */
    oncomment: (text: string) => boolean;
    /** The box opened. */
    onwrite: () => void;
  };
  let { page, source, name, to, blocked, drafts, oncomment, onwrite }: Props = $props();

  let picked = $state("");
  // Read once: pasting leaves a report's page, and its props go with it before the box is closed.
  const key = untrack(() => name);
  const saved = untrack(() => drafts.get(key));
  // Back on the page, the box opens again only if what it quotes is still there.
  const squash = (text: string) => text.replace(/\s+/g, "");
  let about = $state.raw(
    untrack(() => (saved && squash(page.textContent).includes(squash(saved.about.snippet)) ? saved.about.snippet : undefined)),
  );
  let draft = $state(saved?.text ?? "");
  let card: CommentBox;

  $effect(() => {
    const selected = () => {
      const selection = getSelection()!;
      const inside = !selection.isCollapsed && page.contains(selection.anchorNode) && page.contains(selection.focusNode);
      picked = inside ? selection.toString().trim() : "";
      // The box gives way to the button for the new text; what was written waits for the next box.
      if (about !== undefined && picked && picked !== about) about = undefined;
    };
    document.addEventListener("selectionchange", selected);
    return () => document.removeEventListener("selectionchange", selected);
  });

  $effect(() => {
    if (about === undefined) return;
    if (draft) drafts.set(key, { about: { first: 0, last: 0, snippet: about }, text: draft });
    else drafts.delete(key);
  });

  /** Opens the box on the selected text; `false` if there is none. */
  export function comment() {
    if (!picked || blocked) return false;
    about = picked;
    onwrite();
    card.focus();
    return true;
  }

  /** Whether there was a box to close; what was written is dropped. */
  export function close() {
    if (about === undefined) return false;
    about = undefined;
    draft = "";
    drafts.delete(key);
    page?.focus();
    return true;
  }

  function paste() {
    const taken = oncomment(quoteText(source, about!, draft));
    if (taken) close();
    return taken;
  }
</script>

<CommentBox
  bind:this={card}
  bind:draft
  about={about === undefined ? undefined : `“${about.replace(/\s+/g, " ")}”`}
  offered={Boolean(picked)}
  {to}
  {blocked}
  onopen={comment}
  onpaste={paste}
  onclose={close}
/>
