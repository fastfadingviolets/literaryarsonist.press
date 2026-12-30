// pnpm check: test the built site in dist/ before it goes anywhere.
import { parseArgs } from "node:util";
import { checkSite } from "../src/lib/check-site.ts";
import { readPosts } from "../src/lib/posts.ts";
import { site } from "../src/site.config.ts";

const { values } = parseArgs({ options: { "allow-placeholder": { type: "boolean" } } });
const posts = readPosts();
const problems = checkSite({ dist: "dist", posts, site, allowPlaceholder: values["allow-placeholder"] });

for (const problem of problems) console.error(`✗ ${problem}`);
if (problems.length) process.exit(1);
console.log(`Site is good: ${posts.length} post(s).`);
