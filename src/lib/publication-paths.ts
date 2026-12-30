import { site } from "../site.config.ts";

/** getStaticPaths for pages every publication has. */
export const publicationPaths = () =>
  site.publications.map((publication) => ({ params: { publication: publication.slug }, props: { publication } }));
