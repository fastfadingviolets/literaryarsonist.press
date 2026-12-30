import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { buffer } from "node:stream/consumers";
import { type TestContext, test } from "node:test";
import { DOCUMENT, documentRecord, mergeRecord, PUBLICATION, publicationRecord } from "../src/lib/atproto.ts";
import { Pds } from "../src/lib/pds.ts";
import { applyChanges, type Change, planDeletion, planPosts, planPublications } from "../src/lib/publish.ts";
import { blog, makePost, notes, site } from "./fixtures.ts";

type Records = Record<string, Record<string, any>>;

/** A small PDS on this machine: real HTTP, pages of two records, and the same conflict rules. */
async function setup(t: TestContext, records: Records = {}, { withPublications = true } = {}) {
  const store = new Map<string, { cid: string; value: any }>();
  let version = 0;
  const put = (collection: string, rkey: string, value: any) =>
    store.set(`${collection}/${rkey}`, { cid: `cid${++version}`, value });
  if (withPublications) for (const p of [blog, notes]) put(PUBLICATION, p.rkey, storedPublication(p));
  for (const [rkey, value] of Object.entries(records)) put(DOCUMENT, rkey, value);

  const posts: string[] = [];
  const server = createServer(async (req, res) => {
    const raw = await buffer(req);
    const url = new URL(req.url!, "http://pds");
    const method = url.pathname.replace("/xrpc/", "").split(".").at(-1)!;
    const reply = (status: number, body: object) => res.writeHead(status).end(JSON.stringify(body));

    if (method === "listRecords") {
      const prefix = `${url.searchParams.get("collection")}/`;
      const start = Number(url.searchParams.get("cursor") ?? 0);
      const all = [...store].filter(([key]) => key.startsWith(prefix));
      const page = all.slice(start, start + 2);
      return reply(200, {
        records: page.map(([key, record]) => ({ uri: `at://${site.did}/${key}`, ...record })),
        ...(start + 2 < all.length && { cursor: String(start + 2) }),
      });
    }

    posts.push(method);
    if (method === "createSession") {
      const ok = JSON.parse(raw.toString()).password === "right";
      return ok ? reply(200, { did: site.did, accessJwt: "token" }) : reply(401, { error: "AuthenticationRequired" });
    }
    if (req.headers.authorization !== "Bearer token") return reply(401, { error: "AuthMissing" });
    if (method === "uploadBlob") {
      return reply(200, { blob: { $type: "blob", ref: { $link: "x" }, mimeType: req.headers["content-type"], size: raw.length } });
    }
    const { collection, rkey, record, swapRecord } = JSON.parse(raw.toString());
    const current = store.get(`${collection}/${rkey}`);
    if (method === "createRecord" ? current : current?.cid !== swapRecord) return reply(400, { error: "InvalidSwap" });
    if (method === "deleteRecord") store.delete(`${collection}/${rkey}`);
    else put(collection, rkey, record);
    return reply(200, {});
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());

  const pds = new Pds(`http://127.0.0.1:${(server.address() as AddressInfo).port}`, site.did);
  const lines: string[] = [];
  const log = (line: string) => void lines.push(line);
  const apply = async (plan: Promise<Change[]>, options = {}) =>
    applyChanges(await plan, { pds, write: true, password: "right", log, ...options });
  const run = (options = {}, local = [makePost()]) => apply(planPosts(site, local, pds, log), options);
  const remove = (rkey: string) => apply(planDeletion(site, [makePost()], pds, rkey));
  const runPublications = (readIcon?: Parameters<typeof planPublications>[2]) =>
    apply(planPublications(site, pds, readIcon));
  const get = (rkey: string, collection = DOCUMENT) => store.get(`${collection}/${rkey}`)?.value;
  return { run, remove, runPublications, get, put, posts, lines };
}

const post = makePost();
// As stored: fields we left out are absent, not undefined.
const published = mergeRecord({}, documentRecord(site, post));
const storedPublication = (p: typeof blog, icon?: unknown) => mergeRecord({}, publicationRecord(site, p, icon));

test("creates a new post's record, then has nothing left to do", async (t) => {
  const { run, get, lines } = await setup(t);
  await run();
  assert.deepEqual(get(post.rkey), published);
  await run();
  assert.equal(lines.at(-1), "Everything is up to date.");
});

test("a dry run needs no password and sends nothing", async (t) => {
  const { run, get, posts, lines } = await setup(t);
  await run({ write: false, password: undefined });
  assert.deepEqual(posts, []);
  assert.equal(get(post.rkey), undefined);
  assert.match(lines.join("\n"), /create blog\/hello\nDry run/);
});

test("updates an edited post and keeps what other apps added", async (t) => {
  const bskyPostRef = { uri: "at://x", cid: "y" };
  const { run, get } = await setup(t, { [post.rkey]: { ...published, title: "Old", description: "Dropped", bskyPostRef } });
  await run();
  assert.deepEqual(get(post.rkey), { ...published, bskyPostRef });
});

test("stops if a published post was renamed", async (t) => {
  const { run, posts } = await setup(t, { [post.rkey]: published });
  await assert.rejects(run({}, [makePost("renamed")]), /published as \/hello\//);
  assert.deepEqual(posts, []);
});

test("stops if a record belongs to another publication", async (t) => {
  const { run, posts } = await setup(t, { [post.rkey]: { ...published, site: "at://other" } });
  await assert.rejects(run(), /another publication/);
  assert.deepEqual(posts, []);
});

test("stops if a published post moved to the other publication", async (t) => {
  const { run, posts } = await setup(t, { [post.rkey]: published });
  await assert.rejects(run({}, [makePost("hello", post.rkey, notes)]), /another publication/);
  assert.deepEqual(posts, []);
});

test("publishes to both publications", async (t) => {
  const { run, get } = await setup(t);
  await run({}, [post, makePost("hello", "3lzzzzzzzzz24", notes)]);
  assert.match(get(post.rkey).site, new RegExp(`${blog.rkey}$`));
  assert.match(get("3lzzzzzzzzz24").site, new RegExp(`${notes.rkey}$`));
});

test("reports records with no file, on every page, but keeps them", async (t) => {
  const extra = ["3lzzzzzzzzz24", "3lzzzzzzzzz25", "3lzzzzzzzzz26"];
  const { run, get, lines, posts } = await setup(t, {
    ...Object.fromEntries(extra.map((rkey) => [rkey, published])),
    "3lzzzzzzzzz27": { ...published, site: "at://other" },
    [post.rkey]: published,
  });
  await run();
  assert.deepEqual(lines.filter((l) => l.startsWith("note")).map((l) => /--delete (\S+)/.exec(l)![1]), extra);
  for (const rkey of extra) assert.ok(get(rkey));
  assert.deepEqual(posts, []);
});

test("deletes only the record it is told to", async (t) => {
  const { remove, get } = await setup(t, { [post.rkey]: published, "3lzzzzzzzzz24": published, "3lzzzzzzzzz25": published });
  await remove("3lzzzzzzzzz24");
  assert.equal(get("3lzzzzzzzzz24"), undefined);
  assert.ok(get(post.rkey) && get("3lzzzzzzzzz25"));
});

test("won't delete a post that still has a file, or another publication's record", async (t) => {
  const { remove, posts } = await setup(t, { [post.rkey]: published, "3lzzzzzzzzz24": { ...published, site: "at://other" } });
  await assert.rejects(remove(post.rkey), /still exists/);
  await assert.rejects(remove("3lzzzzzzzzz24"), /no post record/);
  await assert.rejects(remove(""), /no post record/);
  assert.deepEqual(posts, []);
});

test("a wrong password changes nothing", async (t) => {
  const { run, posts } = await setup(t);
  await assert.rejects(run({ password: "wrong" }), /createSession failed: HTTP 401/);
  assert.deepEqual(posts, ["createSession"]);
});

test("refuses to write without a password", async (t) => {
  const { run, posts } = await setup(t);
  await assert.rejects(run({ password: undefined }), /ATPROTO_APP_PASSWORD/);
  assert.deepEqual(posts, []);
});

test("posts wait for every publication's record, which --publication creates and updates", async (t) => {
  const { run, runPublications, get, put } = await setup(t, {}, { withPublications: false });
  put(PUBLICATION, blog.rkey, storedPublication(blog));
  await assert.rejects(run(), /\/notes\/ has no record yet.*--publication/);
  put(PUBLICATION, blog.rkey, { ...storedPublication(blog), name: "Old", theirs: "kept" });
  await runPublications((p) => (p === notes ? new Uint8Array([1, 2, 3]) : undefined));
  const icon = { $type: "blob", ref: { $link: "x" }, mimeType: "image/png", size: 3 };
  assert.deepEqual(get(blog.rkey, PUBLICATION), { ...storedPublication(blog), theirs: "kept" });
  assert.deepEqual(get(notes.rkey, PUBLICATION), storedPublication(notes, icon));
  await run();
  assert.ok(get(post.rkey));
});
