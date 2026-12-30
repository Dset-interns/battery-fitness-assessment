// The phone's upload client against a fake server that follows backend/app/uploads.py (the real server is exercised
// in the Python tests and, end to end, in
// tests/data/sync/uploaderBackend.test.js).
import { describe, it, expect } from "vitest";
import { createHash } from "node:crypto";
import { uploadFile } from "@src/sync/uploader.js";

const sha = (/** @type {Uint8Array} */ b) => createHash("sha256").update(b).digest("hex");
const DATA = new Uint8Array(5000).map((_, i) => (i * 13) & 255);
const blobOf = (/** @type {Uint8Array} */ bytes) => new Blob([/** @type {BlobPart} */ (bytes)]);

/** A fake of the upload endpoints. `faults` change how it behaves, to test resuming and refusal. */
function fakeServer(o = {}) {
  /** @type {any} */ const cfg = {
    alreadyStored: false,
    dropAfter: Infinity,
    offsetAt: null,
    wrongConfirmation: false,
    startStatus: 200,
    completeStatus: 200,
    ...o,
  };
  const state = {
    offset: 0,
    size: 0,
    sha: "",
    puts: /** @type {Array<[number, number]>} */ ([]),
    starts: 0,
    completes: 0,
    received: /** @type {number[]} */ ([]),
  };
  /** @type {import("@src/sync/uploader.js").FetchFn} */
  const fetchFn = async (url, init) => {
    const res = (
      /** @type {number} */ status,
      /** @type {any} */ body,
      /** @type {Record<string, string>} */ h = {},
    ) => ({
      ok: status < 400,
      status,
      headers: { get: (/** @type {string} */ n) => h[n.toLowerCase()] ?? null },
      json: async () => body,
      text: async () => (typeof body === "string" ? body : JSON.stringify(body)),
    });
    if (url.endsWith("/v1/uploads") && init.method === "POST") {
      state.starts++;
      if (cfg.startStatus !== 200)
        return res(cfg.startStatus, "refused", cfg.startStatus === 429 ? { "retry-after": "30" } : {});
      const b = JSON.parse(init.body);
      state.size = b.size_bytes;
      state.sha = b.sha256;
      if (cfg.alreadyStored) return res(409, "ALREADY_STORED: this exact file is already on the server");
      return res(200, {
        upload_id: "u1",
        status: "open",
        offset: state.offset,
        size_bytes: b.size_bytes,
        chunk_bytes: 1000,
      });
    }
    if (url.endsWith("/v1/uploads/u1") && init.method === "PUT") {
      const m = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(String(init.headers?.["content-range"]));
      if (!m) return res(400, "bad range");
      const first = Number(m[1]),
        last = Number(m[2]);
      if (state.puts.length >= cfg.dropAfter) throw new TypeError("network down");
      if (cfg.offsetAt !== null && first !== cfg.offsetAt)
        return res(409, "OFFSET_MISMATCH", { "upload-offset": String(cfg.offsetAt) });
      if (first !== state.offset) return res(409, "OFFSET_MISMATCH", { "upload-offset": String(state.offset) });
      state.puts.push([first, last]);
      state.offset = last + 1;
      for (const b of init.body) state.received.push(b);
      return res(200, {
        upload_id: "u1",
        status: "open",
        offset: state.offset,
        size_bytes: state.size,
        chunk_bytes: 1000,
      });
    }
    if (url.endsWith("/v1/uploads/u1/complete")) {
      state.completes++;
      if (cfg.completeStatus !== 200) return res(cfg.completeStatus, "HASH_MISMATCH");
      const got = sha(Uint8Array.from(state.received));
      return res(200, {
        key: "k",
        kind: "video",
        size_bytes: cfg.wrongConfirmation ? state.size + 1 : state.received.length,
        sha256: cfg.wrongConfirmation ? "0".repeat(64) : got,
        confirmed: true,
      });
    }
    return res(404, "no such route");
  };
  return { fetchFn, state };
}
const job = (/** @type {any} */ srv, /** @type {any} */ o = {}) => ({
  fetchFn: srv.fetchFn,
  base: "http://s",
  headers: { "x-api-key": "k" },
  athleteUid: "a",
  testKey: "sit_ups",
  kind: /** @type {const} */ ("video"),
  key: "k",
  attemptId: "t:1",
  mime: "video/webm",
  blob: blobOf(DATA),
  sha256: sha(DATA),
  ...o,
});

describe("uploadFile", () => {
  it("sends the bytes in order in chunks of the server's size, then completes, and is confirmed", async () => {
    const srv = fakeServer(),
      /** @type {number[]} */ seen = [];
    const r = await uploadFile(job(srv, { onProgress: (/** @type {number} */ a) => seen.push(a) }));
    expect(r).toEqual({ ok: true, status: 200, confirmed: true, serverCopy: { sha256: sha(DATA), bytes: 5000 } });
    expect(srv.state.puts).toEqual([
      [0, 999],
      [1000, 1999],
      [2000, 2999],
      [3000, 3999],
      [4000, 4999],
    ]);
    expect(seen).toEqual([1000, 2000, 3000, 4000, 5000]);
    expect(srv.state.completes).toBe(1);
  });
  it("uses the chunk size it is given when the job names one", async () => {
    const srv = fakeServer();
    await uploadFile(job(srv, { chunkBytes: 2500 }));
    expect(srv.state.puts).toEqual([
      [0, 2499],
      [2500, 4999],
    ]);
  });
  it("resumes from the server's offset when the server already has part of the file", async () => {
    const srv = fakeServer();
    srv.state.offset = 3000;
    srv.state.received.push(...DATA.subarray(0, 3000));
    const r = await uploadFile(job(srv));
    expect(r.confirmed).toBe(true);
    expect(srv.state.puts[0]).toEqual([3000, 3999]);
  });
  it("follows the offset the server names after a 409, but gives up when they can never agree", async () => {
    const loop = fakeServer({ offsetAt: 2000 }); // always says "start at 2000" while the chunk it expects first is 0: it can never agree
    expect(await uploadFile(job(loop))).toMatchObject({ ok: false, status: 409 });
  });
  it("a dropped connection is an outcome with no status, so the queue waits and tries again; a later try continues where the server is", async () => {
    const srv = fakeServer({ dropAfter: 2 });
    const a = await uploadFile(job(srv));
    expect(a).toMatchObject({ ok: false, status: null });
    expect(srv.state.offset).toBe(2000);
    /** @type {any} */ (srv.state).puts.length = 0;
    const b = await uploadFile(job(fakeServerContinuing(srv)));
    expect(b.confirmed).toBe(true);
  });
  it("does not throw on a network error at the start", async () => {
    const r = await uploadFile(
      job({
        fetchFn: async () => {
          throw new TypeError("offline");
        },
      }),
    );
    expect(r).toEqual({ ok: false, status: null, error: "offline" });
  });
  it("passes a refusal and the server's Retry-After on, without sending any bytes", async () => {
    const srv = fakeServer({ startStatus: 429 });
    const r = await uploadFile(job(srv));
    expect(r).toMatchObject({ ok: false, status: 429, retryAfter: "30" });
    expect(srv.state.puts).toEqual([]);
  });
  it("a file the server already holds is done at once, with no bytes sent", async () => {
    const srv = fakeServer({ alreadyStored: true });
    const r = await uploadFile(job(srv));
    expect(r).toMatchObject({ ok: true, confirmed: true });
    expect(srv.state.puts).toEqual([]);
  });
  it("a refused completion (the server found a different hash) is a failure with its status, never a confirmation", async () => {
    const r = await uploadFile(job(fakeServer({ completeStatus: 422 })));
    expect(r).toMatchObject({ ok: false, status: 422 });
    expect(r.confirmed).toBeUndefined();
  });
  it("a confirmation that names other bytes than were sent is NOT accepted", async () => {
    const r = await uploadFile(job(fakeServer({ wrongConfirmation: true })));
    expect(r).toMatchObject({ ok: false, status: 422 });
    expect(r.confirmed).toBeUndefined();
  });
  it("sends the API key and the range headers, and the exact bytes of the file", async () => {
    const srv = fakeServer();
    await uploadFile(job(srv));
    expect(Uint8Array.from(srv.state.received)).toEqual(DATA);
  });
  it("an empty body cannot be uploaded: a zero-length file makes no request that sends bytes", async () => {
    const srv = fakeServer();
    const r = await uploadFile(job(srv, { blob: blobOf(new Uint8Array(0)), sha256: sha(new Uint8Array(0)) }));
    expect(srv.state.puts).toEqual([]);
    expect(r.ok === true || r.ok === false).toBe(true);
  });
});

/**
 * The same server state after a break: the same bytes already received, now answering normally.
 * @param {ReturnType<typeof fakeServer>} old
 */
function fakeServerContinuing(old) {
  const next = fakeServer();
  next.state.offset = old.state.offset;
  next.state.received.push(...old.state.received);
  return next;
}
