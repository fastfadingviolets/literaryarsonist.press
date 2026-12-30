import assert from "node:assert/strict";
import { test } from "node:test";
import { parse } from "@atcute/lexicons";
import { SiteStandardDocument, SiteStandardPublication } from "@atcute/standard-site";
import { documentRecord, hasRealDid, plainText, publicationRecord } from "../src/lib/atproto.ts";
import { makePost, site } from "./fixtures.ts";

test("a post becomes a valid standard.site document", () => {
  const record = documentRecord(site, makePost());
  parse(SiteStandardDocument.mainSchema, record);
  assert.equal(record.site, `at://${site.did}/site.standard.publication/${site.publicationRkey}`);
  assert.equal(record.path, "/blog/hello/");
  assert.equal(record.content.text.markdown, "Hi *there*.");
  assert.equal(record.textContent, "Hi there.");
  assert.deepEqual(JSON.parse(JSON.stringify(record)), record);
});

test("the blog becomes a valid standard.site publication", () => {
  parse(SiteStandardPublication.mainSchema, publicationRecord(site));
});

test("plain text keeps every word and no Markdown", () => {
  const markdown = "# One\n\n- *two*\n- [three](https://a.test)\n\n|four|five|\n|--|--|\n|six|seven|\n\n<b>eight</b>[^1]\n\n[^1]: nine";
  assert.deepEqual(plainText(markdown).split("\n\n"), ["One", "two", "three", "four", "five", "six", "seven", "eight", "nine"]);
});

test("spots a placeholder account", () => {
  assert.equal(hasRealDid(site), true);
  assert.equal(hasRealDid({ ...site, did: "did:plc:placeholder" }), false);
});
