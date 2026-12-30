import rss from "@astrojs/rss";
import { feedHtml } from "../lib/feed-html.ts";
import { sortedPosts } from "../lib/sorted-posts.ts";
import { postPath } from "../lib/urls.ts";
import { site } from "../site.config.ts";

/** Everything in this feed gets emailed. Blog posts only. */
export async function GET() {
  return rss({
    title: site.name,
    description: site.description,
    site: site.url,
    items: (await sortedPosts()).map(({ id, data, rendered }) => {
      const url = site.url + postPath(id);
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
