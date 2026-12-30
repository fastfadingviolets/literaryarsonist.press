import type { APIContext } from "astro";
import { publicationUri } from "../../../lib/atproto.ts";
import { publicationPaths } from "../../../lib/publication-paths.ts";
import { type Publication, site } from "../../../site.config.ts";

export const getStaticPaths = publicationPaths;

/** Proves that this address and the atproto publication belong together. */
export const GET = ({ props }: APIContext<{ publication: Publication }>) =>
  new Response(publicationUri(site, props.publication));
