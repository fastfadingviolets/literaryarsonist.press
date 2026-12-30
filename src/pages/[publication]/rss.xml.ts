import rss from "@astrojs/rss";
import type { APIContext } from "astro";
import { publicationUrl } from "../../lib/atproto.ts";
import { feedHtml } from "../../lib/feed-html.ts";
import { publicationPaths } from "../../lib/publication-paths.ts";
import { sortedPosts } from "../../lib/sorted-posts.ts";
import { type Publication, site } from "../../site.config.ts";

export const getStaticPaths = publicationPaths;

/** Everything in a feed can get emailed. This publication's posts only. */
export async function GET({ props: { publication } }: APIContext<{ publication: Publication }>) {
  return rss({
    title: publication.name,
    description: publication.description,
    site: `${publicationUrl(site, publication)}/`,
    items: (await sortedPosts(publication)).map(({ id, data, rendered }) => {
      const url = `${site.url}/${id}/`;
      if (!rendered) throw new Error(`posts/${id}.md was not rendered`);
      return {
        title: data.title,
        description: data.description,
        pubDate: data.pubDate,
        categories: data.tags,
        link: url,
        content: feedHtml(rendered.html, url),
      };
    }),
  });
}
