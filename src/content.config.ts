import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { postSchema, readPosts } from "./lib/posts.ts";

const files = glob({ pattern: "*/*.md", base: "./posts" });

export const collections = {
  posts: defineCollection({
    loader: {
      ...files,
      load: async (context) => {
        readPosts(); // Applies the rules Astro's loader doesn't know about.
        await files.load(context);
      },
    },
    schema: postSchema,
  }),
};
