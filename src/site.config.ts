/** Everything that identifies the site. Set here and nowhere else. */
export const site = {
  /** No trailing slash. */
  url: "https://literaryarsonist.press",
  name: "Tenants of the House",
  description: "Wet notes",
  /** Decides which calendar day a post's date shows as. */
  timeZone: "America/Toronto",
  /** The atproto account that owns the records. */
  did: "did:plc:j3w6epaoicv72rsppeplh2y7",
  /** Record ID of the blog itself. Changing it orphans every published post. */
  publicationRkey: "3n5vqy324awki",
};

export type Site = typeof site;
