import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { documentUri, publicationUri } from "../src/lib/atproto.ts";
import { checkSite } from "../src/lib/check-site.ts";
import { blog, makePost, notes, site } from "./fixtures.ts";

const post = makePost();
const url = "https://example.com/blog/hello/";
const postTag = `<link rel="site.standard.document" href="${documentUri(site, post.rkey)}">`;
const publicationTag = (p: typeof blog) => `<link rel="site.standard.publication" href="${publicationUri(site, p)}">`;
const page = (head = "") => `<html><head>${head}</head><body></body></html>`;
const item = (content = "&lt;p&gt;Hi&lt;/p&gt;", link = url, guid = link) =>
  `<item><link>${link}</link><guid isPermaLink="true">${guid}</guid><content:encoded>${content}</content:encoded></item>`;
const feed = (...items: string[]) => `<rss><channel>${items.join("")}</channel></rss>`;

const good: Record<string, string> = {
  "index.html": page(),
  "blog/index.html": page(publicationTag(blog)),
  "notes/index.html": page(publicationTag(notes)),
  "about/index.html": page(),
  "blog/hello/index.html": page(postTag),
  ".well-known/site.standard.publication/blog": publicationUri(site, blog),
  ".well-known/site.standard.publication/notes": publicationUri(site, notes),
  "blog/rss.xml": feed(item()),
  "notes/rss.xml": feed(),
};

function check(changes: Record<string, string | null> = {}, options = {}) {
  const dist = mkdtempSync(join(tmpdir(), "check-site-"));
  try {
    for (const [name, content] of Object.entries({ ...good, ...changes })) {
      if (content === null) continue;
      mkdirSync(dirname(join(dist, name)), { recursive: true });
      writeFileSync(join(dist, name), content);
    }
    return checkSite({ dist, posts: [post], site, ...options });
  } finally {
    rmSync(dist, { recursive: true });
  }
}

test("accepts a good site", () => assert.deepEqual(check(), []));

for (const [name, changes, message] of [
  ["a post with no tag", { "blog/hello/index.html": page() }, /hello.*atproto tag/],
  ["a post with the wrong tag", { "blog/hello/index.html": page(postTag.replace(post.rkey, "x")) }, /hello.*atproto tag/],
  ["a missing post page", { "blog/hello/index.html": null }, /missing/],
  ["an untagged publication page", { "notes/index.html": page() }, /notes.index.html: atproto tag/],
  ["the other publication's tag", { "notes/index.html": page(publicationTag(blog)) }, /notes.index.html: atproto tag/],
  ["the other publication's post in a feed", { "notes/rss.xml": feed(item()) }, /notes.*not a post in this publication/],
  ["a tag on an ordinary page", { "about/index.html": page(postTag) }, /about.*atproto tag/],
  ["no .well-known file", { ".well-known/site.standard.publication/notes": null }, /well-known/],
  ["a wrong .well-known file", { ".well-known/site.standard.publication/blog": "at://x" }, /well-known/],
  ["no feed", { "blog/rss.xml": null }, /rss.xml: missing/],
  ["a post missing from the feed", { "blog/rss.xml": feed() }, /exactly one item/],
  ["a post twice in the feed", { "blog/rss.xml": feed(item(), item()) }, /exactly one item/],
  ["an ordinary page in the feed", { "blog/rss.xml": feed(item(), item("x", "https://example.com/about/")) }, /not a post in this publication/],
  ["a changed feed ID", { "blog/rss.xml": feed(item("x", url, "other")) }, /wrong ID/],
  ["an empty feed item", { "blog/rss.xml": feed(item("")) }, /no text/],
  ["a relative link", { "blog/rss.xml": feed(item('&lt;a href="/about/"&gt;x&lt;/a&gt;')) }, /relative link/],
  ["a broken link", { "blog/rss.xml": feed(item('&lt;a href="https://example.com/nope/"&gt;x&lt;/a&gt;')) }, /doesn't exist/],
  ["an image Astro would process", { "blog/rss.xml": feed(item('&lt;img __ASTRO_IMAGE_="{}"&gt;')) }, /public\/images/],
  ["a script", { "blog/rss.xml": feed(item("&lt;script&gt;x&lt;/script&gt;")) }, /script/],
] as [string, Record<string, string | null>, RegExp][]) {
  test(`rejects ${name}`, () => assert.match(check(changes).join("\n"), message));
}

test("rejects a placeholder account unless told not to", () => {
  const placeholder = { site: { ...site, did: "did:plc:placeholder" } };
  assert.match(check({}, placeholder).join("\n"), /not a real account ID/);
  assert.doesNotMatch(check({}, { ...placeholder, allowPlaceholder: true }).join("\n"), /not a real account ID/);
});
