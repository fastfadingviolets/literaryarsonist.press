import { readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { validate as isTid } from "@atcute/tid";
import { z } from "astro/zod";
import { parse as parseYaml } from "yaml";

/** Strict, so a misspelled field is an error instead of being ignored. */
export const postSchema = z.strictObject({
  title: z.string().min(1),
  pubDate: z.coerce.date(),
  rkey: z.string().refine(isTid, "must be a record ID made by `pnpm new`"),
  description: z.string().optional(),
  tags: z.array(z.string()).optional(),
});

export type Post = z.infer<typeof postSchema> & { slug: string; body: string };

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const HAS_ZONE = /(Z|[+-]\d{2}:\d{2})$/;

export const isSlug = (value: string) => SLUG.test(value);

export function slugify(title: string): string {
  return title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f'’]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function splitFrontmatter(source: string): { frontmatter: string; body: string } {
  const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)([\s\S]*)$/.exec(source);
  if (!match) throw new Error("must start with frontmatter between --- lines");
  return { frontmatter: match[1]!, body: match[2]!.trim() };
}

export function parsePost(slug: string, source: string): Post {
  if (!isSlug(slug)) {
    throw new Error("filename may only use lowercase letters, numbers and single hyphens");
  }
  const { frontmatter, body } = splitFrontmatter(source);
  const data = parseYaml(frontmatter) ?? {};
  // Without a zone, Astro and Node would read the same time differently.
  const date = data.pubDate;
  if (typeof date === "string" && !DATE_ONLY.test(date) && !HAS_ZONE.test(date)) {
    throw new Error("pubDate needs a time zone, like 2026-12-30T09:00:00-05:00");
  }
  const result = postSchema.safeParse(data);
  if (!result.success) {
    throw new Error(result.error.issues.map((i) => `${i.path.join(".") || "frontmatter"}: ${i.message}`).join("; "));
  }
  if (!body) throw new Error("has no text");
  return { ...result.data, slug, body };
}

export function readPosts(dir = "posts"): Post[] {
  const posts = readdirSync(dir)
    .filter((name) => name.endsWith(".md"))
    .sort()
    .map((name) => {
      const path = join(dir, name);
      try {
        return parsePost(basename(name, ".md"), readFileSync(path, "utf8"));
      } catch (error) {
        throw new Error(`${path}: ${(error as Error).message}`);
      }
    });

  const seen = new Map<string, string>();
  for (const { rkey, slug } of posts) {
    const other = seen.get(rkey);
    if (other) throw new Error(`posts/${other}.md and posts/${slug}.md have the same rkey`);
    seen.set(rkey, slug);
  }
  return posts;
}
