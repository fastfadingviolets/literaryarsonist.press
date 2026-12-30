// pnpm new "Title": start a draft.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { now } from "@atcute/tid";
import { slugify } from "../src/lib/posts.ts";

const title = process.argv.slice(2).join(" ").trim();
const slug = slugify(title);
if (!slug) {
  console.error('Usage: pnpm new "Title of the post"');
  process.exit(1);
}

const path = `drafts/${slug}.md`;
for (const taken of [path, `posts/${slug}.md`]) {
  if (existsSync(taken)) {
    console.error(`${taken} already exists.`);
    process.exit(1);
  }
}

mkdirSync("drafts", { recursive: true });
writeFileSync(path, `---\ntitle: ${JSON.stringify(title)}\nrkey: "${now()}"\n---\n\n`, { flag: "wx" });
console.log(path);
