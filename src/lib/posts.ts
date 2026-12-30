import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { validate as isTid } from "@atcute/tid";
import { parseFrontmatter } from "astro/markdown";
import { z } from "astro/zod";
import { parse as parseYaml } from "yaml";
import { type Publication, site } from "../site.config.ts";

/** Strict, so a misspelled field is an error instead of being ignored. */
export const postSchema = z.strictObject({
  title: z.string().min(1),
  pubDate: z.coerce.date(),
  rkey: z.string().refine(isTid, "must be a record ID made by `pnpm new`"),
  description: z.string().optional(),
  tags: z.array(z.string()).optional(),
});

export type Post = z.infer<typeof postSchema> & { publication: Publication; slug: string; body: string };

/** Where a post lives, on the site and in posts/: "blog/my-post". */
export const postId = ({ publication, slug }: Post) => `${publication.slug}/${slug}`;

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const HAS_ZONE = /(Z|[+-]\d{2}:\d{2})$/;

export function slugify(title: string): string {
  return title
    .normalize("NFKD")
    .replace(/[\u0300-\u036f'’]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** Uses Astro's own splitter, so the page and the record agree on where a post starts. */
function splitFrontmatter(source: string): { frontmatter: string; body: string } {
  const { rawFrontmatter, content } = parseFrontmatter(source);
  if (!rawFrontmatter) throw new Error("must start with frontmatter between --- lines");
  return { frontmatter: rawFrontmatter.trim(), body: content.trim() };
}

/** Sets a post's date, leaving the rest of its frontmatter as written. */
export function datePost(source: string, date: Date): string {
  const { frontmatter, body } = splitFrontmatter(source);
  const undated = frontmatter.replace(/^pubDate:.*\r?\n?/m, "").trimEnd();
  return `---\n${undated}\npubDate: ${date.toISOString()}\n---\n\n${body}\n`;
}

export function parsePost(publication: Publication, slug: string, source: string): Post {
  if (!SLUG.test(slug)) {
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
  return { ...result.data, publication, slug, body };
}

export function readPosts(dir = "posts", publications = site.publications): Post[] {
  const folders = new Set(publications.map(({ slug }) => slug));
  for (const name of readdirSync(dir)) {
    if (!name.startsWith(".") && !folders.has(name)) {
      throw new Error(`${join(dir, name)}: posts go in a publication's folder: ${[...folders].join(", ")}`);
    }
  }

  const posts = publications.flatMap((publication) => {
    const folder = join(dir, publication.slug);
    if (!existsSync(folder)) return [];
    return readdirSync(folder)
      .filter((name) => name.endsWith(".md"))
      .sort()
      .map((name) => {
        const path = join(folder, name);
        try {
          return parsePost(publication, basename(name, ".md"), readFileSync(path, "utf8"));
        } catch (error) {
          throw new Error(`${path}: ${(error as Error).message}`);
        }
      });
  });

  const seen = new Map<string, string>();
  for (const post of posts) {
    const other = seen.get(post.rkey);
    if (other) throw new Error(`posts/${other}.md and posts/${postId(post)}.md have the same rkey`);
    seen.set(post.rkey, postId(post));
  }
  return posts;
}
