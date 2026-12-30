import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { postSchema } from "./lib/posts.ts";

export const collections = {
  posts: defineCollection({
    loader: glob({ pattern: "*.md", base: "./posts" }),
    schema: postSchema,
  }),
};
