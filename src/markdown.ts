import MarkdownIt from "markdown-it";

// HTML is parsed only to tell comments apart: none of it goes through as written.
const markdown = new MarkdownIt({ html: true });
const onlyComments = /^\s*(<!--(?:(?!-->)[\s\S])*-->\s*)+$/;
markdown.renderer.rules.html_block = markdown.renderer.rules.html_inline = (tokens, i) =>
  onlyComments.test(tokens[i].content) ? "" : markdown.utils.escapeHtml(tokens[i].content);
// Not a link: one click would take the app to that page.
markdown.renderer.rules.link_open = (tokens, i) =>
  `<span class="link" title="${markdown.utils.escapeHtml(String(tokens[i].attrGet("href") ?? ""))}">`;
markdown.renderer.rules.link_close = () => "</span>";
markdown.renderer.rules.image = (tokens, i) =>
  markdown.utils.escapeHtml(tokens[i].content ? `[image: ${tokens[i].content}]` : "[image]");

/** Markdown's own reading of the block between "---" at the top would be a rule and a heading. */
const top = /^---\r?\n([\s\S]*?\r?\n)---(\r?\n|$)/;

export function renderMarkdown(text: string) {
  const block = top.exec(text);
  if (!block) return markdown.render(text);
  const written = markdown.utils.escapeHtml(block[1].replaceAll("\r", ""));
  return `<pre><code>${written}</code></pre>\n${markdown.render(text.slice(block[0].length))}`;
}

export const isMarkdown = (path: string) => /\.(md|markdown)$/i.test(path);
