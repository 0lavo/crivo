import assert from "node:assert/strict";
import { test } from "node:test";
import { isMarkdown, renderMarkdown, startsInPreview } from "../src/markdown.ts";

test("headings, lists and tables come out formatted", () => {
  const html = renderMarkdown("# Title\n\n- one\n\n| a |\n|---|\n| b |\n");
  assert.match(html, /<h1>Title<\/h1>/);
  assert.match(html, /<li>one<\/li>/);
  assert.match(html, /<td>b<\/td>/);
});

// The file comes from the repository: nothing in it may run, or load anything.
test("HTML in the file shows as text", () => {
  const html = renderMarkdown('<script>alert(1)</script>\n\nwith <img src=x onerror="alert(1)"> inside\n');
  assert.doesNotMatch(html, /<script|<img/);
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /&lt;img/);
  // A block of its own stays apart from what follows.
  assert.equal(renderMarkdown("<div>\nx\n</div>\n"), "<pre><code>&lt;div&gt;\nx\n&lt;/div&gt;\n</code></pre>\n");
});

test("an HTML comment does not show, and hides nothing after it", () => {
  assert.equal(renderMarkdown("<!-- a note\nfor the agent -->\n\nRead <!-- this --> me\n"), "<p>Read  me</p>\n");
  const html = renderMarkdown("<!-- a --> <script>alert(1)</script>\n");
  assert.doesNotMatch(html, /<script/);
  assert.match(html, /&lt;script&gt;/);
  // Words on the same line as the comment do not bring it back.
  assert.doesNotMatch(renderMarkdown("<!-- note --> Important\n\n<div>\n<!-- inside -->\n</div>\n"), /note|inside/);
});

// A link would take the whole app to that page.
test("a link cannot be clicked, and says where it goes", () => {
  const html = renderMarkdown('[the ADR](docs/adr/"x".md) and <https://example.com>\n');
  assert.doesNotMatch(html, /<a[\s>]|href=/);
  assert.match(html, /<span class="link" title="docs\/adr\/%22x%22\.md">the ADR<\/span>/);
  assert.match(html, /<span class="link" title="https:\/\/example\.com">https:\/\/example\.com<\/span>/);
});

// The app loads nothing from the repository or from the internet.
test("an image shows as its description", () => {
  const html = renderMarkdown("![the <flow>](docs/flow.png) ![](https://example.com/x.png)\n");
  assert.doesNotMatch(html, /<img|example\.com/);
  assert.match(html, /\[image: the &lt;flow&gt;\] \[image\]/);
});

test("the block at the top of an agent's file shows as it is written", () => {
  const html = renderMarkdown("---\r\nname: x\r\ndescription: <b>\r\n---\r\n# Body\r\n");
  assert.equal(html, "<pre><code>name: x\ndescription: &lt;b&gt;\n</code></pre>\n<h1>Body</h1>\n");
  // As Windows editors may save it: with a byte order mark.
  assert.match(renderMarkdown("\uFEFF---\nname: x\n---\n"), /^<pre><code>name: x/);
  // A rule at the top with no second one is only a rule.
  assert.equal(renderMarkdown("---\ntext\n"), "<hr>\n<p>text</p>\n");
});

test("a task in a list shows as a box", () => {
  const html = renderMarkdown("- [ ] open\n- [x] done\n\n[ ] not a task, `- [x]` neither\n");
  assert.match(html, /<li class="task">☐ open<\/li>/);
  assert.match(html, /<li class="task">☑ done<\/li>/);
  assert.match(html, /<p>\[ \] not a task, <code>- \[x\]<\/code> neither<\/p>/);
});

test("Markdown files are told by their name", () => {
  assert.deepEqual(["README.md", "docs/A.MD", "notes.markdown", "md", "a.md.ts", "a.mdx"].map(isMarkdown), [
    true, true, true, false, false, false,
  ]);
});

// Anything else in "preview" would lose its place on a Refresh.
test("only a Markdown file that is just read starts formatted", () => {
  assert.equal(startsInPreview("README.md", "unchanged", false), true);
  assert.equal(startsInPreview("src/a.ts", "unchanged", false), false);
  assert.equal(startsInPreview("README.md", "changed", false), false);
  // A Comment half written is about lines of the source.
  assert.equal(startsInPreview("README.md", "unchanged", true), false);
});
