import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { XMLParser } from "fast-xml-parser";
import { ELEMENT_NODE, type Node, parse, walkSync } from "ultrahtml";
import type { Site } from "../site.config.ts";
import { DOCUMENT, documentUri, hasRealDid, PUBLICATION, publicationUri } from "./atproto.ts";
import type { Post } from "./posts.ts";
import { postPath } from "./urls.ts";

type Options = { dist: string; posts: Post[]; site: Site; allowPlaceholder?: boolean };

/** Compares the built site with the posts. Returns everything that is wrong. */
export function checkSite({ dist, posts, site, allowPlaceholder }: Options): string[] {
  const problems: string[] = [];
  const expect = (ok: boolean, problem: string) => void (ok || problems.push(problem));

  expect(allowPlaceholder || hasRealDid(site), "src/site.config.ts: did is not a real account ID");

  // Tags: exactly the right one on each post and the homepage, and none elsewhere.
  const expected = new Map([["index.html", { rel: PUBLICATION, href: publicationUri(site) }]]);
  for (const post of posts) {
    const page = join(postPath(post.slug), "index.html").slice(1);
    expected.set(page, { rel: DOCUMENT, href: documentUri(site, post.rkey) });
    expect(existsSync(join(dist, page)), `${page}: missing`);
  }
  for (const page of readdirSync(dist, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".html"))) {
    const want = expected.get(page);
    const tags = elements(readFileSync(join(dist, page), "utf8"))
      .filter((el) => el.name === "link" && [DOCUMENT, PUBLICATION].includes(el.attributes.rel))
      .map((el) => `${el.attributes.rel} ${el.attributes.href}`);
    const wanted = want ? [`${want.rel} ${want.href}`] : [];
    expect(tags.join() === wanted.join(), `${page}: atproto tag is [${tags}], expected [${wanted}]`);
  }

  const wellKnown = join(dist, ".well-known", PUBLICATION);
  expect(
    existsSync(wellKnown) && readFileSync(wellKnown, "utf8").trim() === publicationUri(site),
    `.well-known/${PUBLICATION}: missing or wrong`,
  );

  // Feed: whatever is in here gets emailed.
  const feed = join(dist, "rss.xml");
  if (!existsSync(feed)) return [...problems, "rss.xml: missing"];
  const parser = new XMLParser({ isArray: (name) => name === "item", parseTagValue: false });
  const items: Record<string, any>[] = parser.parse(readFileSync(feed, "utf8")).rss.channel.item ?? [];
  const urls = new Set(posts.map((post) => site.url + postPath(post.slug)));

  for (const url of urls) {
    expect(items.filter((item) => item.link === url).length === 1, `rss.xml: needs exactly one item for ${url}`);
  }
  for (const item of items) {
    const at = `rss.xml: ${item.link}`;
    expect(urls.has(item.link), `${at} is not a blog post`);
    expect((item.guid?.["#text"] ?? item.guid) === item.link, `${at} has the wrong ID`);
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

function elements(html: string): Node[] {
  const found: Node[] = [];
  walkSync(parse(html), (node: Node) => void (node.type === ELEMENT_NODE && found.push(node)));
  return found;
}
