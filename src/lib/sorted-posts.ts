import { getCollection } from "astro:content";

export async function sortedPosts() {
  const posts = await getCollection("posts");
  return posts.sort((a, b) => b.data.pubDate.valueOf() - a.data.pubDate.valueOf());
}
