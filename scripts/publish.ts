// pnpm records: compare posts with their atproto records. Changes nothing without --write.
import { existsSync, readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { hasRealDid, NO_REAL_DID } from "../src/lib/atproto.ts";
import { findPds, Pds } from "../src/lib/pds.ts";
import { readPosts } from "../src/lib/posts.ts";
import { applyChanges, planDeletion, planPosts, planPublications } from "../src/lib/publish.ts";
import { type Publication, site } from "../src/site.config.ts";

const MAX_ICON_BYTES = 1_000_000;

function readIcon({ slug }: Publication) {
  const path = `public/icons/${slug}.png`;
  if (!existsSync(path)) return undefined;
  const bytes = new Uint8Array(readFileSync(path));
  if (bytes.length > MAX_ICON_BYTES) throw new Error(`${path} must be under 1 MB`);
  return bytes;
}

try {
  const { values } = parseArgs({
    options: { write: { type: "boolean" }, publication: { type: "boolean" }, delete: { type: "string" } },
  });
  if (values.publication && values.delete !== undefined) throw new Error("Use --publication or --delete, not both");
  if (!hasRealDid(site)) throw new Error(NO_REAL_DID);

  const pds = new Pds(await findPds(site.did), site.did);
  const changes = values.publication
    ? await planPublications(site, pds, readIcon)
    : values.delete !== undefined
      ? await planDeletion(site, readPosts(), pds, values.delete)
      : await planPosts(site, readPosts(), pds);
  await applyChanges(changes, { pds, write: values.write, password: process.env.ATPROTO_APP_PASSWORD });
} catch (error) {
  console.error(`✗ ${(error as Error).message}`);
  process.exit(1);
}
