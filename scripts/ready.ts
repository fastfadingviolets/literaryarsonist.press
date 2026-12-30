// pnpm ready <slug>: date a draft and move it into posts/.
import { existsSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { basename } from "node:path";
import { datePost, parsePost } from "../src/lib/posts.ts";

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const slug = basename(process.argv[2] ?? "", ".md");
if (!slug) fail("Usage: pnpm ready <slug>");

const from = `drafts/${slug}.md`;
const to = `posts/${slug}.md`;
if (!existsSync(from)) fail(`${from} does not exist.`);
if (existsSync(to)) fail(`${to} already exists.`);

try {
  const source = datePost(readFileSync(from, "utf8"), new Date());
  parsePost(slug, source);
  writeFileSync(to, source, { flag: "wx" });
  unlinkSync(from);
} catch (error) {
  fail(`${from}: ${(error as Error).message}`);
}
console.log(`${to} is ready. Preview it with pnpm dev, then commit and push to publish and email it.`);
