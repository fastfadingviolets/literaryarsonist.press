import { isDeepStrictEqual } from "node:util";
import type { Publication, Site } from "../site.config.ts";
import { DOCUMENT, documentRecord, mergeRecord, PUBLICATION, publicationRecord, publicationUri } from "./atproto.ts";
import type { Pds } from "./pds.ts";
import { type Post, postId } from "./posts.ts";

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

const isOurs = (site: Site, document: Record<string, unknown>) =>
  site.publications.some((publication) => document.site === publicationUri(site, publication));

/** Brings every post's record up to date. */
export async function planPosts(site: Site, posts: Post[], pds: Pds, log: Log = console.log): Promise<Change[]> {
  const [publications, documents] = await Promise.all([pds.list(PUBLICATION), pds.list(DOCUMENT)]);
  for (const { slug, rkey } of site.publications) {
    if (!publications.some((record) => record.rkey === rkey)) {
      throw new Error(`/${slug}/ has no record yet. Publish it first with --publication --write.`);
    }
  }

  const remote = new Map(documents.map((record) => [record.rkey, record]));
  const changes: Change[] = [];

  for (const post of posts) {
    const record = documentRecord(site, post);
    const existing = remote.get(post.rkey);
    if (!existing) {
      changes.push({ summary: `create ${postId(post)}`, apply: () => pds.create(DOCUMENT, post.rkey, record) });
      continue;
    }
    if (existing.value.site !== record.site) {
      throw new Error(`posts/${postId(post)}.md: its rkey belongs to a record from another publication`);
    }
    if (existing.value.path !== record.path) {
      throw new Error(
        `posts/${postId(post)}.md was published as ${existing.value.path}. Rename the file back: ` +
          "a new address breaks links and could email the post again.",
      );
    }
    const updated = mergeRecord(existing.value, record);
    if (!isDeepStrictEqual(existing.value, updated)) {
      changes.push({
        summary: `update ${postId(post)}`,
        apply: () => pds.update(DOCUMENT, post.rkey, updated, existing.cid),
      });
    }
  }

  const known = new Set(posts.map((post) => post.rkey));
  for (const { rkey, value } of documents) {
    if (isOurs(site, value) && !known.has(rkey)) {
      log(`note: "${value.title}" has a record but no file. To remove the record: --delete ${rkey} --write`);
    }
  }
  return changes;
}

/** Deletes one post's record. */
export async function planDeletion(site: Site, posts: Post[], pds: Pds, rkey: string): Promise<Change[]> {
  const post = posts.find((p) => p.rkey === rkey);
  if (post) throw new Error(`posts/${postId(post)}.md still exists, so its record would just come back. Delete the file first.`);
  const existing = (await pds.list(DOCUMENT)).find((record) => record.rkey === rkey);
  if (!existing || !isOurs(site, existing.value)) throw new Error(`This site has no post record ${rkey}`);
  return [{ summary: `delete "${existing.value.title}"`, apply: () => pds.delete(DOCUMENT, rkey, existing.cid) }];
}

/** Creates or updates the publications' own records. Icons are the bytes of a PNG. */
export async function planPublications(
  site: Site,
  pds: Pds,
  readIcon: (publication: Publication) => Uint8Array<ArrayBuffer> | undefined = () => undefined,
): Promise<Change[]> {
  const remote = await pds.list(PUBLICATION);
  return site.publications.map((publication) => {
    const { slug, rkey } = publication;
    const existing = remote.find((record) => record.rkey === rkey);
    const icon = readIcon(publication);
    return {
      summary: `${existing ? "update" : "create"} the record for /${slug}/, ${icon ? "with" : "without"} an icon`,
      apply: async () => {
        const record = publicationRecord(site, publication, icon && (await pds.upload(icon, "image/png")));
        return existing
          ? pds.update(PUBLICATION, rkey, mergeRecord(existing.value, record), existing.cid)
          : pds.create(PUBLICATION, rkey, record);
      },
    };
  });
}
