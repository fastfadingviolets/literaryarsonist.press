import { isDeepStrictEqual } from "node:util";
import type { Site } from "../site.config.ts";
import {
  DOCUMENT, DOCUMENT_FIELDS, documentRecord, hasRealDid, PUBLICATION, publicationRecord, publicationUri,
} from "./atproto.ts";
import type { Pds } from "./pds.ts";
import type { Post } from "./posts.ts";

export type Icon = { bytes: Uint8Array<ArrayBuffer>; type: string };

export type Options = {
  site: Site;
  posts: Post[];
  pds: Pds;
  /** Without this, nothing is changed. */
  write?: boolean;
  password?: string;
  /** Publish the blog's own record instead of its posts. */
  publication?: boolean;
  icon?: Icon;
  /** Delete this one post's record, and do nothing else. */
  delete?: string;
  log?: (line: string) => void;
};

type Change = { summary: string; apply: () => Promise<unknown> };

export async function publish(options: Options): Promise<void> {
  const { site, write, password, log = console.log } = options;
  if (!hasRealDid(site)) throw new Error("src/site.config.ts: did is not a real account ID");
  if (write && !password) throw new Error("--write needs ATPROTO_APP_PASSWORD to be set");

  const changes = await (options.publication
    ? publicationChanges(options)
    : options.delete !== undefined
      ? deletion(options, options.delete)
      : postChanges(options, log));

  if (!changes.length) return log("Everything is up to date.");
  for (const { summary } of changes) log(summary);
  if (!write) return log("Dry run: nothing was changed. Add --write to do this.");

  await options.pds.login(password!);
  for (const { apply } of changes) await apply();
  log("Done.");
}

async function postChanges({ site, posts, pds }: Options, log: (line: string) => void): Promise<Change[]> {
  const publications = await pds.list(PUBLICATION);
  if (!publications.some((record) => record.rkey === site.publicationRkey)) {
    throw new Error("The blog has no record yet. Publish it first with --publication --write.");
  }

  const remote = new Map((await pds.list(DOCUMENT)).map((record) => [record.rkey, record]));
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
    const fromOtherApps = Object.fromEntries(
      Object.entries(existing.value).filter(([field]) => !DOCUMENT_FIELDS.includes(field)),
    );
    const updated = { ...fromOtherApps, ...record };
    if (!isDeepStrictEqual(existing.value, updated)) {
      changes.push({
        summary: `update ${post.slug}`,
        apply: () => pds.update(DOCUMENT, post.rkey, updated, existing.cid),
      });
    }
  }

  const known = new Set(posts.map((post) => post.rkey));
  for (const { rkey, value } of remote.values()) {
    if (value.site === publicationUri(site) && !known.has(rkey)) {
      log(`note: "${value.title}" has a record but no file. To remove the record: --delete ${rkey} --write`);
    }
  }
  return changes;
}

async function deletion({ site, posts, pds }: Options, rkey: string): Promise<Change[]> {
  const post = posts.find((p) => p.rkey === rkey);
  if (post) throw new Error(`posts/${post.slug}.md still exists, so its record would just come back. Delete the file first.`);
  const existing = (await pds.list(DOCUMENT)).find((record) => record.rkey === rkey);
  if (existing?.value.site !== publicationUri(site)) throw new Error(`This blog has no record ${rkey}`);
  return [{ summary: `delete "${existing.value.title}"`, apply: () => pds.delete(DOCUMENT, rkey, existing.cid) }];
}

async function publicationChanges({ site, pds, icon }: Options): Promise<Change[]> {
  const existing = (await pds.list(PUBLICATION)).find((record) => record.rkey === site.publicationRkey);
  return [
    {
      summary: `${existing ? "update" : "create"} the blog's record, ${icon ? "with" : "without"} an icon`,
      apply: async () => {
        const record = publicationRecord(site, icon && (await pds.upload(icon.bytes, icon.type)));
        return existing
          ? pds.update(PUBLICATION, site.publicationRkey, record, existing.cid)
          : pds.create(PUBLICATION, site.publicationRkey, record);
      },
    },
  ];
}
