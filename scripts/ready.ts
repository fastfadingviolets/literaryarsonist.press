// pnpm ready <publication>/<slug>: date a draft and move it into posts/.
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { datePost, parsePost } from "../src/lib/posts.ts";
import { site } from "../src/site.config.ts";

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

// Also accepts the path that pnpm new prints.
const id = (process.argv[2] ?? "").replace(/^drafts\//, "").replace(/\.md$/, "");
const [folder, slug, ...rest] = id.split("/");
const publication = site.publications.find((p) => p.slug === folder);
if (!publication || !slug || rest.length) {
  fail(`Usage: pnpm ready <${site.publications.map((p) => p.slug).join("|")}>/<slug>`);
}

const from = `drafts/${id}.md`;
const to = `posts/${id}.md`;
if (!existsSync(from)) fail(`${from} does not exist.`);
if (existsSync(to)) fail(`${to} already exists.`);

try {
  const source = datePost(readFileSync(from, "utf8"), new Date());
  parsePost(publication, slug, source);
  mkdirSync(`posts/${publication.slug}`, { recursive: true });
  writeFileSync(to, source, { flag: "wx" });
  unlinkSync(from);
} catch (error) {
  fail(`${from}: ${(error as Error).message}`);
}
console.log(`${to} is ready. Preview it with pnpm dev, then commit and push to publish it.`);
