import { publicationUri } from "../../lib/atproto.ts";
import { site } from "../../site.config.ts";

/** Proves that this domain and the atproto publication belong together. */
export const GET = () => new Response(publicationUri(site));
