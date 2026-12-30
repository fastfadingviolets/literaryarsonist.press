import assert from "node:assert/strict";
import { test } from "node:test";
import { feedHtml } from "../src/lib/feed-html.ts";

const url = "https://example.com/blog/post/";

for (const [name, input, expected] of [
  ["root links", '<a href="/about/">x</a>', '<a href="https://example.com/about/">x</a>'],
  ["relative links", '<a href="../other/">x</a>', '<a href="https://example.com/blog/other/">x</a>'],
  ["footnote links", '<a href="#fn-1">1</a>', '<a href="https://example.com/blog/post/#fn-1">1</a>'],
  ["images", '<p><img src="/images/a.jpg" alt="A"></p>', '<p><img src="https://example.com/images/a.jpg" alt="A"></p>'],
  ["complete links", '<a href="https://a.test/?a=1&amp;b=2">x</a>', '<a href="https://a.test/?a=1&amp;b=2">x</a>'],
  ["email links", '<a href="mailto:a@a.test">x</a>', '<a href="mailto:a@a.test">x</a>'],
  ["scripts", "<div><p>a</p><script>b()</script><style>c{}</style></div>", "<div><p>a</p></div>"],
  ["top-level scripts", "<script>b()</script><p>a</p>", "<p>a</p>"],
  ["escaped text", "<p>a &lt;b&gt; &amp; c</p>", "<p>a &lt;b&gt; &amp; c</p>"],
] as const) {
  test(`handles ${name}`, () => assert.equal(feedHtml(input, url), expected));
}
