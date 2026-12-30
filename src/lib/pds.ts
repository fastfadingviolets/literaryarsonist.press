/** The few atproto calls this site needs. A PDS is the server that holds an account's records. */

export type RemoteRecord = { rkey: string; cid: string; value: Record<string, any> };

const get = (url: string | URL, init?: RequestInit) => fetch(url, { ...init, signal: AbortSignal.timeout(30_000) });

/** Looks up which server holds an account. */
export async function findPds(did: string): Promise<string> {
  const url = did.startsWith("did:web:")
    ? `https://${did.slice("did:web:".length)}/.well-known/did.json`
    : `https://plc.directory/${did}`;
  const response = await get(url);
  if (!response.ok) throw new Error(`Couldn't look up ${did}: HTTP ${response.status}`);
  const doc = (await response.json()) as { service?: { id: string; serviceEndpoint: string }[] };
  const pds = doc.service?.find((s) => s.id.endsWith("#atproto_pds"))?.serviceEndpoint;
  if (!pds) throw new Error(`${did} has no server listed`);
  return pds;
}

export class Pds {
  #token?: string;
  readonly url: string;
  readonly did: string;

  constructor(url: string, did: string) {
    this.url = url;
    this.did = did;
  }

  async #call(method: string, init: RequestInit & { params?: Record<string, string> } = {}): Promise<any> {
    const url = new URL(`/xrpc/${method}`, this.url);
    for (const [key, value] of Object.entries(init.params ?? {})) url.searchParams.set(key, value);
    const headers = new Headers(init.headers);
    if (this.#token) headers.set("authorization", `Bearer ${this.#token}`);
    const response = await get(url, { ...init, headers });
    if (!response.ok) throw new Error(`${method} failed: HTTP ${response.status} ${await response.text()}`);
    return response.json();
  }

  #post(method: string, body: object) {
    return this.#call(method, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  async login(password: string) {
    const session = await this.#post("com.atproto.server.createSession", { identifier: this.did, password });
    if (session.did !== this.did) throw new Error(`Logged in as ${session.did}, expected ${this.did}`);
    this.#token = session.accessJwt;
  }

  /** Public: needs no login. */
  async list(collection: string): Promise<RemoteRecord[]> {
    const records: RemoteRecord[] = [];
    let cursor: string | undefined;
    do {
      const page = await this.#call("com.atproto.repo.listRecords", {
        params: { repo: this.did, collection, limit: "100", ...(cursor && { cursor }) },
      });
      for (const { uri, cid, value } of page.records) records.push({ rkey: uri.split("/").at(-1), cid, value });
      cursor = page.cursor;
    } while (cursor);
    return records;
  }

  /** Fails if the record already exists. */
  create(collection: string, rkey: string, record: object) {
    return this.#post("com.atproto.repo.createRecord", { repo: this.did, collection, rkey, record });
  }

  /** Fails if the record changed since it was read. */
  update(collection: string, rkey: string, record: object, swapRecord: string) {
    return this.#post("com.atproto.repo.putRecord", { repo: this.did, collection, rkey, record, swapRecord });
  }

  /** Fails if the record changed since it was read. */
  delete(collection: string, rkey: string, swapRecord: string) {
    return this.#post("com.atproto.repo.deleteRecord", { repo: this.did, collection, rkey, swapRecord });
  }

  async upload(bytes: Uint8Array<ArrayBuffer>, type: string): Promise<unknown> {
    const { blob } = await this.#call("com.atproto.repo.uploadBlob", {
      method: "POST",
      headers: { "content-type": type },
      body: bytes,
    });
    return blob;
  }
}
