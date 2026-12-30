import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { parsePost, readPosts, slugify } from "../src/lib/posts.ts";

const post = (fields: string, body = "Hi.") => `---\ntitle: A\nrkey: "3lzzzzzzzzz22"\n${fields}\n---\n${body}`;

test("reads a post", () => {
  const parsed = parsePost("a", post("pubDate: 2026-12-30T09:00:00-05:00"));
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
  test(`rejects ${name}`, () => assert.throws(() => parsePost(slug, source), message));
}

test("makes slugs", () => {
  assert.equal(slugify("  Café: what's *next*? "), "cafe-whats-next");
  assert.equal(slugify("???"), "");
});

test("rejects two posts with the same rkey", () => {
  const dir = mkdtempSync(join(tmpdir(), "posts-"));
  try {
    for (const name of ["a.md", "b.md"]) writeFileSync(join(dir, name), post("pubDate: 2026-12-30"));
    assert.throws(() => readPosts(dir), /same rkey/);
  } finally {
    rmSync(dir, { recursive: true });
  }
});
