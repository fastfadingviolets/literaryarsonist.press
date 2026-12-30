import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { datePost, parsePost, readPosts, slugify } from "../src/lib/posts.ts";
import { blog, notes } from "./fixtures.ts";

const post = (fields: string, body = "Hi.") => `---\ntitle: A\nrkey: "3lzzzzzzzzz22"\n${fields}\n---\n${body}`;

test("reads a post", () => {
  const parsed = parsePost(blog, "a", post("pubDate: 2026-12-30T09:00:00-05:00"));
  assert.equal(parsed.pubDate.toISOString(), "2026-12-30T14:00:00.000Z");
  assert.equal(parsed.body, "Hi.");
});

for (const [name, slug, source, message] of [
  ["a bad filename", "My Post", post("pubDate: 2026-12-30"), /filename/],
  ["a time with no zone", "a", post("pubDate: 2026-12-30T09:00:00"), /time zone/],
  ["a missing date", "a", post("tags: []"), /pubDate/],
  ["a misspelled field", "a", post("pubDate: 2026-12-30\ndescripton: x"), /descripton/],
  ["a bad rkey", "a", post("pubDate: 2026-12-30").replace("3lzzzzzzzzz22", "nope"), /rkey/],
  ["an empty body", "a", post("pubDate: 2026-12-30", ""), /no text/],
  ["no frontmatter", "a", "Hi.", /frontmatter/],
] as const) {
  test(`rejects ${name}`, () => assert.throws(() => parsePost(blog, slug, source), message));
}

test("makes slugs", () => {
  assert.equal(slugify("  Café: what's *next*? "), "cafe-whats-next");
  assert.equal(slugify("???"), "");
});

function readFrom(...paths: string[]) {
  const dir = mkdtempSync(join(tmpdir(), "posts-"));
  try {
    for (const path of paths) {
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      writeFileSync(join(dir, path), post("pubDate: 2026-12-30"));
    }
    return readPosts(dir, [blog, notes]);
  } finally {
    rmSync(dir, { recursive: true });
  }
}

test("a post's folder decides its publication, and empty ones are fine", () => {
  assert.deepEqual(readFrom("notes/a.md").map((p) => [p.publication, p.slug]), [[notes, "a"]]);
});

test("rejects two posts with the same rkey, even across publications", () => {
  assert.throws(() => readFrom("blog/a.md", "notes/b.md"), /blog\/a.md and posts\/notes\/b.md have the same rkey/);
});

test("rejects posts outside a publication's folder", () => {
  assert.throws(() => readFrom("a.md"), /publication's folder/);
  assert.throws(() => readFrom("essays/a.md"), /publication's folder/);
});

test("dates a draft, replacing any old date and keeping everything else", () => {
  const date = new Date("2026-12-30T14:00:00Z");
  const draft = '---\ntitle: A # note\npubDate: 2020-01-01\nrkey: "3lzzzzzzzzz22"\n---\n\nHi.\n\n---\n\nBye.\n';
  const dated = datePost(draft, date);
  assert.equal(dated, '---\ntitle: A # note\nrkey: "3lzzzzzzzzz22"\npubDate: 2026-12-30T14:00:00.000Z\n---\n\nHi.\n\n---\n\nBye.\n');
  assert.equal(datePost(dated, date), dated);
});
