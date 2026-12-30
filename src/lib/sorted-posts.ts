import { getCollection } from "astro:content";
import type { Publication } from "../site.config.ts";

/** A publication's posts, newest first. Each post's id is its address: "blog/my-post". */
export async function sortedPosts({ slug }: Publication) {
  const posts = await getCollection("posts", ({ id }) => id.startsWith(`${slug}/`));
  return posts.sort((a, b) => b.data.pubDate.valueOf() - a.data.pubDate.valueOf());
}
