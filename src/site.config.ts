/** Everything that identifies the site. Set here and nowhere else. */
export const site = {
  /** No trailing slash. */
  url: "https://literaryarsonist.press",
  name: "Literary Arsonist",
  description: "A personal site and blog.",
  /** Decides which calendar day a post's date shows as. */
  timeZone: "America/Toronto",
  /** The atproto account that owns the records. */
  did: "did:plc:placeholder",
  /** Record ID of the blog itself. Changing it orphans every published post. */
  publicationRkey: "3n5vqy324awki",
};

export type Site = typeof site;
