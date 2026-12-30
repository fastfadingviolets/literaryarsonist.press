// pnpm new <publication> "Title": start a draft.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { now } from "@atcute/tid";
import { slugify } from "../src/lib/posts.ts";
import { site } from "../src/site.config.ts";

const [publication = "", ...words] = process.argv.slice(2);
const title = words.join(" ").trim();
const slug = slugify(title);
const publications = site.publications.map((p) => p.slug);
if (!publications.includes(publication) || !slug) {
  console.error(`Usage: pnpm new <${publications.join("|")}> "Title of the post"`);
  process.exit(1);
}

const path = `drafts/${publication}/${slug}.md`;
for (const taken of [path, `posts/${publication}/${slug}.md`]) {
  if (existsSync(taken)) {
    console.error(`${taken} already exists.`);
    process.exit(1);
  }
}

mkdirSync(`drafts/${publication}`, { recursive: true });
writeFileSync(path, `---\ntitle: ${JSON.stringify(title)}\nrkey: "${now()}"\n---\n\n`, { flag: "wx" });
console.log(path);
