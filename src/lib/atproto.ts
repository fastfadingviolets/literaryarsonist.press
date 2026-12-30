import type { Nodes } from "mdast";
import { fromMarkdown } from "mdast-util-from-markdown";
import { gfmFromMarkdown } from "mdast-util-gfm";
import { toString } from "mdast-util-to-string";
import { gfm } from "micromark-extension-gfm";
import type { Site } from "../site.config.ts";
import type { Post } from "./posts.ts";
import { postPath } from "./urls.ts";

export const PUBLICATION = "site.standard.publication";
export const DOCUMENT = "site.standard.document";

export const publicationUri = (site: Site) => `at://${site.did}/${PUBLICATION}/${site.publicationRkey}`;
export const documentUri = (site: Site, rkey: string) => `at://${site.did}/${DOCUMENT}/${rkey}`;

export const hasRealDid = (site: Site) => /^did:(plc:[a-z2-7]{24}|web:[a-z0-9.-]+)$/.test(site.did);

/** Fields this site writes. Anything else on a record was added by another app. */
export const DOCUMENT_FIELDS = [
  "$type", "site", "path", "title", "description", "publishedAt", "tags", "content", "textContent",
];

export function documentRecord(site: Site, post: Post) {
  return {
    $type: DOCUMENT,
    site: publicationUri(site),
    path: postPath(post.slug),
    title: post.title,
    ...(post.description && { description: post.description }),
    publishedAt: post.pubDate.toISOString(),
    ...(post.tags?.length && { tags: post.tags }),
    content: {
      $type: "at.markpub.markdown",
      flavor: "gfm",
      text: { $type: "at.markpub.text", markdown: post.body },
    },
    textContent: plainText(post.body),
  };
}

export function publicationRecord(site: Site, icon?: unknown) {
  return {
    $type: PUBLICATION,
    url: site.url,
    name: site.name,
    description: site.description,
    ...(icon ? { icon } : {}),
    preferences: { showInDiscover: true },
  };
}

/** The words of a post without its Markdown. Bluesky works out reading time from this. */
export function plainText(markdown: string): string {
  const blocks: string[] = [];
  const visit = (node: Nodes) => {
    if (["paragraph", "heading", "code", "tableCell"].includes(node.type)) {
      blocks.push(toString(node, { includeHtml: false }));
    } else if ("children" in node) {
      node.children.forEach(visit);
    }
  };
  visit(fromMarkdown(markdown, { extensions: [gfm()], mdastExtensions: [gfmFromMarkdown()] }));
  return blocks.filter(Boolean).join("\n\n");
}
