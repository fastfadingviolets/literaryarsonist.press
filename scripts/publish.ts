// pnpm records: compare posts with their atproto records. Changes nothing without --write.
import { existsSync, readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { hasRealDid } from "../src/lib/atproto.ts";
import { findPds, Pds } from "../src/lib/pds.ts";
import { readPosts } from "../src/lib/posts.ts";
import { type Icon, publish } from "../src/lib/publish.ts";
import { site } from "../src/site.config.ts";

const ICON = "public/icon.png";
const MAX_ICON_BYTES = 1_000_000;

function readIcon(): Icon | undefined {
  if (!existsSync(ICON)) return undefined;
  const bytes = new Uint8Array(readFileSync(ICON));
  if (bytes.length > MAX_ICON_BYTES) throw new Error(`${ICON} must be under 1 MB`);
  return { bytes, type: "image/png" };
}

try {
  const { values } = parseArgs({
    options: { write: { type: "boolean" }, publication: { type: "boolean" }, delete: { type: "string" } },
  });
  if (values.publication && values.delete !== undefined) throw new Error("Use --publication or --delete, not both");
  if (!hasRealDid(site)) throw new Error("src/site.config.ts: did is not a real account ID");
  await publish({
    ...values,
    site,
    posts: readPosts(),
    pds: new Pds(await findPds(site.did), site.did),
    password: process.env.ATPROTO_APP_PASSWORD,
    icon: values.publication ? readIcon() : undefined,
  });
} catch (error) {
  console.error(`✗ ${(error as Error).message}`);
  process.exit(1);
}
