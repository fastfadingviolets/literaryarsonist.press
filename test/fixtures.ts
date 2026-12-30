import { parsePost } from "../src/lib/posts.ts";
import type { Site } from "../src/site.config.ts";

export const site: Site = {
  url: "https://example.com",
  name: "Example",
  description: "An example.",
  timeZone: "UTC",
  did: `did:plc:${"a".repeat(24)}`,
  publicationRkey: "3lzzzzzzzzz22",
};

export const makePost = (slug = "hello", rkey = "3lzzzzzzzzz23", body = "Hi *there*.") =>
  parsePost(slug, `---\ntitle: Hello\nrkey: "${rkey}"\npubDate: 2026-12-30\n---\n${body}`);
