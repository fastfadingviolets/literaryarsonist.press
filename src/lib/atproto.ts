import type { Nodes } from "mdast";
import { fromMarkdown } from "mdast-util-from-markdown";
import { gfmFromMarkdown } from "mdast-util-gfm";
import { toString } from "mdast-util-to-string";
import { gfm } from "micromark-extension-gfm";
import type { Publication, Site } from "../site.config.ts";
import type { Post } from "./posts.ts";

export const PUBLICATION = "site.standard.publication";
export const DOCUMENT = "site.standard.document";

export const publicationUrl = (site: Site, { slug }: Publication) => `${site.url}/${slug}`;
export const publicationUri = (site: Site, { rkey }: Publication) => `at://${site.did}/${PUBLICATION}/${rkey}`;
export const documentUri = (site: Site, rkey: string) => `at://${site.did}/${DOCUMENT}/${rkey}`;

export const NO_REAL_DID = "src/site.config.ts: did is not a real account ID";
export const hasRealDid = (site: Site) => /^did:(plc:[a-z2-7]{24}|web:[a-z0-9.-]+)$/.test(site.did);

/**
 * What a record should become: our fields, plus anything another app added to it.
 * The builders below set every field we own, using undefined for "remove this".
 */
export const mergeRecord = (existing: object, ours: object): Record<string, unknown> =>
  JSON.parse(JSON.stringify({ ...existing, ...ours }));

export function documentRecord(site: Site, post: Post) {
  return {
    $type: DOCUMENT,
    site: publicationUri(site, post.publication),
    path: `/${post.slug}/`, // Added to the publication's address.
    title: post.title,
    description: post.description || undefined,
    publishedAt: post.pubDate.toISOString(),
    tags: post.tags?.length ? post.tags : undefined,
    content: {
      $type: "at.markpub.markdown",
      flavor: "gfm",
      text: { $type: "at.markpub.text", markdown: post.body },
    },
    textContent: plainText(post.body),
  };
}

export function publicationRecord(site: Site, publication: Publication, icon?: unknown) {
  return {
    $type: PUBLICATION,
    url: publicationUrl(site, publication),
    name: publication.name,
    description: publication.description,
    icon,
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
