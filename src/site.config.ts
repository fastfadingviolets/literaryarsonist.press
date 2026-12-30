export type Publication = {
  /** Its address and its folder in posts/. "blog" means /blog/ and posts/blog/. */
  slug: string;
  /** What the site's menu calls it. */
  label: string;
  /** Shown on its page, in its feed and to atproto readers. */
  name: string;
  description: string;
  /** ID of its atproto record. Changing it orphans every post in it. */
  rkey: string;
};

export type Site = {
  /** No trailing slash. */
  url: string;
  name: string;
  description: string;
  /** Decides which calendar day a post's date shows as. */
  timeZone: string;
  /** The atproto account that owns the records. */
  did: string;
  publications: Publication[];
};

/** Everything that identifies the site. Set here and nowhere else. */
export const site: Site = {
  url: "https://literaryarsonist.press",
  name: "Violet writes",
  description: "Pick a lane",
  timeZone: "America/Toronto",
  did: "did:plc:j3w6epaoicv72rsppeplh2y7",
  publications: [
    {
      slug: "notes",
      label: "Notes",
      name: "Tenants of the House",
      description: "Thoughts",
      rkey: "3n5vrnlw5dgfa",
    },
  ],
};
