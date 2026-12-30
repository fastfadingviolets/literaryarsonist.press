import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { XMLParser } from "fast-xml-parser";
import { type Node, parse } from "ultrahtml";
import { querySelectorAll } from "ultrahtml/selector";
import type { Publication, Site } from "../site.config.ts";
import { DOCUMENT, documentUri, hasRealDid, NO_REAL_DID, PUBLICATION, publicationUri, publicationUrl } from "./atproto.ts";
import { type Post, postId } from "./posts.ts";

type Options = { dist: string; posts: Post[]; site: Site; allowPlaceholder?: boolean };

/** Compares the built site with the posts. Returns everything that is wrong. */
export function checkSite({ dist, posts, site, allowPlaceholder }: Options): string[] {
  const problems: string[] = [];
  const expect = (ok: boolean, problem: string) => void (ok || problems.push(problem));

  expect(allowPlaceholder || hasRealDid(site), NO_REAL_DID);

  // Tags: exactly the right one on each post and publication page, and none elsewhere.
  const expected = new Map(
    site.publications.map((p) => [`${p.slug}/index.html`, `${PUBLICATION} ${publicationUri(site, p)}`]),
  );
  for (const post of posts) {
    const page = `${postId(post)}/index.html`;
    expected.set(page, `${DOCUMENT} ${documentUri(site, post.rkey)}`);
  }
  for (const page of expected.keys()) expect(existsSync(join(dist, page)), `${page}: missing`);
  for (const page of readdirSync(dist, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".html"))) {
    const tags = elements(readFileSync(join(dist, page), "utf8"))
      .filter((el) => el.name === "link" && [DOCUMENT, PUBLICATION].includes(el.attributes.rel))
      .map((el) => `${el.attributes.rel} ${el.attributes.href}`);
    const wanted = expected.get(page) ?? "";
    expect(tags.join() === wanted, `${page}: atproto tag is [${tags}], expected [${wanted}]`);
  }

  for (const publication of site.publications) {
    const wellKnown = `.well-known/${PUBLICATION}/${publication.slug}`;
    const file = join(dist, wellKnown);
    expect(
      existsSync(file) && readFileSync(file, "utf8").trim() === publicationUri(site, publication),
      `${wellKnown}: missing or wrong`,
    );
    problems.push(...checkFeed({ dist, site, publication, posts: posts.filter((p) => p.publication === publication) }));
  }
  return problems;
}

/** Whatever is in a feed can get emailed. */
function checkFeed({ dist, site, publication, posts }: Omit<Options, "allowPlaceholder"> & { publication: Publication }) {
  const problems: string[] = [];
  const expect = (ok: boolean, problem: string) => void (ok || problems.push(problem));

  const name = `${publication.slug}/rss.xml`;
  if (!existsSync(join(dist, name))) return [`${name}: missing`];
  const parser = new XMLParser({ isArray: (tag) => tag === "item", parseTagValue: false });
  const items: Record<string, any>[] = parser.parse(readFileSync(join(dist, name), "utf8")).rss.channel.item ?? [];
  const urls = new Set(posts.map((post) => `${publicationUrl(site, publication)}/${post.slug}/`));

  for (const url of urls) {
    expect(items.filter((item) => item.link === url).length === 1, `${name}: needs exactly one item for ${url}`);
  }
  for (const item of items) {
    const at = `${name}: ${item.link}`;
    expect(urls.has(item.link), `${at} is not a post in this publication`);
    expect(item.guid === item.link, `${at} has the wrong ID`);
    const html = item["content:encoded"] ?? "";
    expect(html.trim() !== "", `${at} has no text`);

    for (const el of elements(html)) {
      expect(el.name !== "script", `${at} contains a script`);
      expect(
        el.name !== "img" || Boolean(el.attributes.src),
        `${at} has an image with no address. Put images in public/images and link to /images/...`,
      );
      for (const link of [el.attributes.href, el.attributes.src]) {
        if (link === undefined) continue;
        if (!URL.canParse(link)) {
          problems.push(`${at} has a relative link: ${link}`);
        } else if (new URL(link).origin === site.url) {
          const path = decodeURIComponent(new URL(link).pathname);
          const file = join(dist, path.endsWith("/") ? `${path}index.html` : path);
          expect(existsSync(file), `${at} links to a page or file that doesn't exist: ${path}`);
        }
      }
    }
  }
  return problems;
}

const elements = (html: string): Node[] => querySelectorAll(parse(html), "*");
