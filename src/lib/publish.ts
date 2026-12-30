import { isDeepStrictEqual } from "node:util";
import type { Site } from "../site.config.ts";
import { DOCUMENT, documentRecord, mergeRecord, PUBLICATION, publicationRecord, publicationUri } from "./atproto.ts";
import type { Pds } from "./pds.ts";
import type { Post } from "./posts.ts";

/** Planning only reads. Nothing changes until applyChanges runs these with write on. */
export type Change = { summary: string; apply: () => Promise<unknown> };

type Log = (line: string) => void;

export async function applyChanges(
  changes: Change[],
  { pds, write, password, log = console.log }: { pds: Pds; write?: boolean; password?: string; log?: Log },
): Promise<void> {
  if (!changes.length) return log("Everything is up to date.");
  for (const { summary } of changes) log(summary);
  if (!write) return log("Dry run: nothing was changed. Add --write to do this.");

  if (!password) throw new Error("--write needs ATPROTO_APP_PASSWORD to be set");
  await pds.login(password);
  for (const { apply } of changes) await apply();
  log("Done.");
}

/** Brings every post's record up to date. */
export async function planPosts(site: Site, posts: Post[], pds: Pds, log: Log = console.log): Promise<Change[]> {
  const [publications, documents] = await Promise.all([pds.list(PUBLICATION), pds.list(DOCUMENT)]);
  if (!publications.some((record) => record.rkey === site.publicationRkey)) {
    throw new Error("The blog has no record yet. Publish it first with --publication --write.");
  }

  const remote = new Map(documents.map((record) => [record.rkey, record]));
  const changes: Change[] = [];

  for (const post of posts) {
    const record = documentRecord(site, post);
    const existing = remote.get(post.rkey);
    if (!existing) {
      changes.push({ summary: `create ${post.slug}`, apply: () => pds.create(DOCUMENT, post.rkey, record) });
      continue;
    }
    if (existing.value.site !== record.site) {
      throw new Error(`posts/${post.slug}.md: its rkey belongs to a record from another publication`);
    }
    if (existing.value.path !== record.path) {
      throw new Error(
        `posts/${post.slug}.md was published at ${existing.value.path}. Rename the file back: ` +
          "a new address breaks links and could email the post again.",
      );
    }
    const updated = mergeRecord(existing.value, record);
    if (!isDeepStrictEqual(existing.value, updated)) {
      changes.push({
        summary: `update ${post.slug}`,
        apply: () => pds.update(DOCUMENT, post.rkey, updated, existing.cid),
      });
    }
  }

  const known = new Set(posts.map((post) => post.rkey));
  for (const { rkey, value } of documents) {
    if (value.site === publicationUri(site) && !known.has(rkey)) {
      log(`note: "${value.title}" has a record but no file. To remove the record: --delete ${rkey} --write`);
    }
  }
  return changes;
}

/** Deletes one post's record. */
export async function planDeletion(site: Site, posts: Post[], pds: Pds, rkey: string): Promise<Change[]> {
  const post = posts.find((p) => p.rkey === rkey);
  if (post) throw new Error(`posts/${post.slug}.md still exists, so its record would just come back. Delete the file first.`);
  const existing = (await pds.list(DOCUMENT)).find((record) => record.rkey === rkey);
  if (existing?.value.site !== publicationUri(site)) throw new Error(`This blog has no record ${rkey}`);
  return [{ summary: `delete "${existing.value.title}"`, apply: () => pds.delete(DOCUMENT, rkey, existing.cid) }];
}

/** Creates or updates the blog's own record. The icon is the bytes of a PNG. */
export async function planPublication(site: Site, pds: Pds, icon?: Uint8Array<ArrayBuffer>): Promise<Change[]> {
  const existing = (await pds.list(PUBLICATION)).find((record) => record.rkey === site.publicationRkey);
  return [
    {
      summary: `${existing ? "update" : "create"} the blog's record, ${icon ? "with" : "without"} an icon`,
      apply: async () => {
        const record = publicationRecord(site, icon && (await pds.upload(icon, "image/png")));
        return existing
          ? pds.update(PUBLICATION, site.publicationRkey, mergeRecord(existing.value, record), existing.cid)
          : pds.create(PUBLICATION, site.publicationRkey, record);
      },
    },
  ];
}
