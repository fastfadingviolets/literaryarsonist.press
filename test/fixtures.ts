import { parsePost } from "../src/lib/posts.ts";
import type { Site } from "../src/site.config.ts";

export const blog = { slug: "blog", label: "Blog", name: "The Blog", description: "Long.", rkey: "3lzzzzzzzzz22" };
export const notes = { slug: "notes", label: "Notes", name: "The Notes", description: "Short.", rkey: "3lzzzzzzzzz32" };

export const site: Site = {
  url: "https://example.com",
  name: "Example",
  description: "An example.",
  timeZone: "UTC",
  did: `did:plc:${"a".repeat(24)}`,
  publications: [blog, notes],
};

export const makePost = (slug = "hello", rkey = "3lzzzzzzzzz23", publication = blog) =>
  parsePost(publication, slug, `---\ntitle: Hello\nrkey: "${rkey}"\npubDate: 2026-12-30\n---\nHi *there*.`);
