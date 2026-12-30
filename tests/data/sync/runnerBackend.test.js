// One sync run (src/sync/runner.js) of a phone against the REAL backend, started as a child process: signed
// declarations are verified by the server, uploads are resumable and
// confirmed by hash and size, withdrawals erase. Skipped when the backend's environment is not installed (npm run
// backend:setup). Synthetic data only.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { backendPython } from "../../../tools/backend/py.mjs";
import { reconnected, retryByHand, itemId } from "@src/sync/queue.js";
import { makePhone, makeBridge, sha256Hex } from "../../helpers/syncWorld.js";

const ROOT = path.resolve(import.meta.dirname, "../../..");
const PY = backendPython(ROOT);
const PORT = 47900 + Math.floor(Math.random() * 90);
const BASE = `http://127.0.0.1:${PORT}`;
const CHUNK = 8000;
const VIDEO = new Uint8Array(30_000).map((_, i) => (i * 13 + (i >> 7)) & 255);

/** @type {import("node:child_process").ChildProcess|null} */ let server = null;
/** @type {string} */ let media = "";
let n = 0; // every test uses its own device id, so one test's athletes and keys never touch another's

beforeAll(async () => {
  if (!PY) return;
  media = fs.mkdtempSync(path.join(os.tmpdir(), "bfa-runner-"));
  server = spawn(PY, [path.join(ROOT, "backend/scripts/serve_test.py"), String(PORT), media], {
    stdio: ["ignore", "pipe", "inherit"],
    env: { ...process.env, BFA_CHUNK_BYTES: String(CHUNK) },
  });
  await new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error("backend did not start")), 20000);
    server?.stdout?.on("data", d => {
      if (String(d).includes("ready")) {
        clearTimeout(t);
        res(null);
      }
    });
    server?.on("exit", () => rej(new Error("backend exited")));
  });
  for (let i = 0; i < 80; i++) {
    try {
      if ((await fetch(BASE + "/healthz")).ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise(r => setTimeout(r, 100));
  }
}, 40000);
afterAll(() => {
  server?.kill();
  if (media) fs.rmSync(media, { recursive: true, force: true });
});

const real = (/** @type {string} */ url, /** @type {any} */ init) => fetch(url, init);
const stats = async () =>
  /** @type {any} */ (await (await fetch(BASE + "/v1/stats", { headers: { "x-api-key": "ek" } })).json());
/** @param {Partial<Parameters<typeof makePhone>[0]>} [over] */
const newPhone = (over = {}) =>
  makePhone({
    base: BASE,
    fetchFn: /** @type {any} */ (real),
    deviceId: `device-run-${String(++n).padStart(4, "0")}`,
    ...over,
  });
/** @param {ReturnType<typeof newPhone>} P @param {string} [id] */
async function withVideo(P, id = "1", video = VIDEO) {
  P.addAthlete(id);
  return P.addVideoResult(id, "sit_ups", video);
}
const puts = (/** @type {string[]} */ r) => r.filter(x => x.startsWith("PUT /v1/uploads/"));

describe.skipIf(!PY)("a sync run against the real backend", () => {
  it("registers the key, sends the athlete, uploads the signed video in chunks and is confirmed with the same hash and size", async () => {
    const P = newPhone(),
      v = await withVideo(P);
    const r = await P.run();
    expect(r).toMatchObject({
      outcome: "done",
      athletes: 1,
      attempts: 1,
      uploaded: 1,
      deletedLocal: 0,
      problems: [],
      queue: { total: 0 },
    });
    expect(P.registered).toBe(1);
    expect(P.requests[0]).toBe("POST /v1/sync"); // the key went first (it is not in this list: the helper registers it itself), then the results
    expect(puts(P.requests)).toHaveLength(Math.ceil(VIDEO.length / CHUNK));
    expect(P.requests.at(-1)).toMatch(/^POST \/v1\/uploads\/.+\/complete$/);
    const uid = P.uids["1"],
      stored = fs.readdirSync(path.join(media, uid)).filter(f => !f.endsWith(".part"));
    expect(stored).toHaveLength(1);
    expect(sha256Hex(new Uint8Array(fs.readFileSync(path.join(media, uid, stored[0]))))).toBe(v.hash);
    expect(P.results["1:sit_ups"].attemptsHistory[0].video).toMatchObject({ uploaded: true });
    expect(P.blobs.has(v.key)).toBe(true); // the setting is off: the phone keeps its copy
  });

  it("a second run with nothing changed sends nothing at all", async () => {
    const P = newPhone();
    await withVideo(P);
    await P.run();
    P.requests.length = 0;
    expect(await P.run()).toMatchObject({ outcome: "done", athletes: 0, attempts: 0, uploaded: 0 });
    expect(P.requests).toEqual([]);
  });

  it("a change to the athlete is sent again, but the video that is already on the server is not", async () => {
    const P = newPhone();
    await withVideo(P);
    await P.run();
    P.requests.length = 0;
    P.athletes[0].name = "Renamed Athlete";
    expect(await P.run()).toMatchObject({ outcome: "done", athletes: 1, uploaded: 0 });
    expect(P.requests).toEqual(["POST /v1/sync"]);
  });

  it("marking a video uploaded does not make the athlete look changed", async () => {
    const P = newPhone();
    await withVideo(P);
    await P.run();
    expect(P.changed()).toEqual([]);
  });

  it("an upload that breaks in the middle is resumed from the server's offset by the next run, not started again", async () => {
    let putsSeen = 0;
    const P = newPhone({
      fetchFn: /** @type {any} */ (
        async (/** @type {string} */ url, /** @type {any} */ init) => {
          if (init.method === "PUT" && url.includes("/v1/uploads/") && ++putsSeen === 3)
            throw new TypeError("network lost");
          return fetch(url, init);
        }
      ),
    });
    await withVideo(P);
    const first = await P.run();
    expect(first.outcome).toBe("partial");
    const item = P.queue.find(i => i.kind === "video");
    expect(item).toMatchObject({ state: "waiting", failures: 0, networkFailures: 1, waitingForNetwork: true }); // a dropped connection is not a failed try (T1)
    expect(/** @type {number} */ (item.notBefore)).toBeGreaterThan(P.clock.t);
    expect(first.uploaded).toBe(0);
    P.requests.length = 0;
    P.advance(60_000);
    const second = await P.run();
    expect(second).toMatchObject({ outcome: "done", uploaded: 1 });
    expect(puts(P.requests)).toHaveLength(Math.ceil((VIDEO.length - 2 * CHUNK) / CHUNK)); // only what the server did not have: two chunks were already there
    expect(
      sha256Hex(
        new Uint8Array(
          fs.readFileSync(
            path.join(
              media,
              P.uids["1"],
              fs.readdirSync(path.join(media, P.uids["1"])).filter(f => !f.endsWith(".part"))[0],
            ),
          ),
        ),
      ),
    ).toBe(sha256Hex(VIDEO));
  });

  it("with no connection nothing is sent; once it is back the waiting items are tried within 15 seconds (the 30 s target)", async () => {
    let up = false;
    const P = newPhone({
      fetchFn: /** @type {any} */ (
        async (/** @type {string} */ url, /** @type {any} */ init) => {
          if (!up) throw new TypeError("Failed to fetch");
          return fetch(url, init);
        }
      ),
    });
    await withVideo(P);
    P.online = false;
    expect(await P.run()).toMatchObject({ outcome: "offline", queue: { total: 0 } });
    expect(P.requests).toEqual([]);
    P.online = true; // the phone thinks it is online but the server is not reachable
    const down = await P.run();
    expect(down.outcome).toBe("partial");
    expect(down.problems).toContain("No connection to the server.");
    const results = P.queue.find(i => i.kind === "results");
    expect(results).toMatchObject({ state: "waiting", waitingForNetwork: true });
    expect(/** @type {number} */ (results.notBefore) - P.clock.t).toBeGreaterThan(0);
    up = true;
    P.queue = reconnected(P.queue, P.clock.t, () => 0.99); // the "online" event
    expect(/** @type {number} */ (P.queue.find(i => i.kind === "results").notBefore) - P.clock.t).toBeLessThanOrEqual(
      15_000,
    );
    P.advance(15_000);
    expect(await P.run()).toMatchObject({ outcome: "done", athletes: 1, uploaded: 1 });
  });

  it("an athlete whose declaration was not signed is sent without the video, and the reason is logged", async () => {
    const P = newPhone();
    P.addAthlete("1");
    await P.addVideoResult("1", "sit_ups", VIDEO, { signed: false });
    const r = await P.run();
    expect(r).toMatchObject({ outcome: "done", athletes: 1, attempts: 1, uploaded: 0 });
    expect(P.queue.filter(i => i.kind === "video")).toEqual([]);
    expect(P.log).toContainEqual(
      expect.objectContaining({ code: "SYNC_VIDEO_NOT_QUEUED", reason: "unsigned_declaration" }),
    );
    expect(puts(P.requests)).toEqual([]);
  });

  it("a key the server does not accept stops the run as 'auth', parks the item as failed, and a retry by hand with the right key succeeds", async () => {
    const P = newPhone({ headers: { "x-api-key": "wrong" } });
    await withVideo(P);
    const r = await P.run();
    expect(r.outcome).toBe("auth");
    expect(r.problems[0]).toMatch(/refused the key/);
    expect(P.queue.find(i => i.kind === "results")).toMatchObject({ state: "failed" });
    expect(P.requests).toEqual([]); // refused when the signing key was registered: nothing else is tried with a key that is not accepted
    const fixed = makePhone({ base: BASE, fetchFn: /** @type {any} */ (real), deviceId: P.deviceId, bridge: P.bridge });
    fixed.athletes = P.athletes;
    fixed.results = P.results;
    fixed.blobs = P.blobs;
    fixed.queue = retryByHand(P.queue, itemId({ kind: "results", athleteId: "all" }));
    expect(await fixed.run()).toMatchObject({ outcome: "done", athletes: 1, uploaded: 1 });
  });

  it("a withdrawal is sent first, erases the athlete on the server, and asking again (already gone) is also done", async () => {
    const P = newPhone();
    P.addAthlete("1", "Leaving Athlete");
    P.addAthlete("2", "Staying Athlete");
    await P.addVideoResult("1", "sit_ups", VIDEO);
    await P.addVideoResult("2", "sit_ups", VIDEO);
    await P.run();
    const before = (await stats()).athletes;
    const uid = P.uids["1"];
    P.athletes = P.athletes.filter(a => a.id !== "1"); // the page removes the athlete from the phone ...
    P.queue = [
      ...P.queue,
      { id: "withdrawal:1::", kind: "withdrawal", athleteId: "1", key: uid, state: "pending", failures: 0 },
    ]; // ... and queues the withdrawal
    P.athletes[0].name = "Staying Athlete, renamed"; // so that there is also something to send
    P.requests.length = 0;
    const r = await P.run();
    expect(r).toMatchObject({ outcome: "done", withdrawn: 1, athletes: 1 });
    expect(P.requests[0]).toBe(`POST /v1/athletes/${uid}/withdraw`);
    expect((await stats()).athletes).toBe(before - 1);
    expect((await fetch(`${BASE}/v1/athletes/${uid}`, { headers: { "x-api-key": "ak" } })).status).toBe(404);
    P.queue = [{ id: "withdrawal:1::", kind: "withdrawal", athleteId: "1", key: uid, state: "pending", failures: 0 }];
    expect(await P.run()).toMatchObject({ outcome: "done", withdrawn: 1 }); // 404: already erased
    expect(P.queue).toEqual([]);
  });

  it("a withdrawal queued while the run is uploading is not lost: it is still queued after the run, and the next run erases the athlete on the server (senior MAJOR-1)", async () => {
    /** @type {ReturnType<typeof newPhone>|null} */ let P = null;
    let removed = false;
    P = newPhone({
      fetchFn: /** @type {any} */ (
        async (/** @type {string} */ url, /** @type {any} */ init) => {
          if (!removed && init.method === "PUT" && url.includes("/v1/uploads/") && P) {
            // the assessor removes athlete 1 in the middle of the first upload
            removed = true;
            const uid = P.uids["1"];
            P.athletes = P.athletes.filter(a => a.id !== "1");
            P.queue = [
              ...P.queue.filter(i => String(i.athleteId) !== "1"),
              { id: "withdrawal:1::", kind: "withdrawal", athleteId: "1", key: uid, state: "pending", failures: 0 },
            ];
          }
          return fetch(url, init);
        }
      ),
    });
    P.addAthlete("1", "Leaving Athlete");
    P.addAthlete("2", "Staying Athlete");
    await P.addVideoResult("1", "sit_ups", VIDEO);
    await P.addVideoResult("2", "sit_ups", VIDEO);
    const r1 = await P.run();
    expect(removed).toBe(true);
    const uid = P.uids["1"];
    expect(P.queue.map(i => i.id)).toContain("withdrawal:1::"); // the run's own changes did not overwrite it
    expect(r1.outcome).toBe("partial");
    expect((await fetch(`${BASE}/v1/athletes/${uid}`, { headers: { "x-api-key": "ak" } })).status).toBe(200); // the server still holds the copy: the erase is pending, not forgotten
    const before = (await stats()).athletes;
    const r2 = await P.run();
    expect(r2).toMatchObject({ withdrawn: 1 });
    expect(P.queue.some(i => i.kind === "withdrawal")).toBe(false);
    expect((await fetch(`${BASE}/v1/athletes/${uid}`, { headers: { "x-api-key": "ak" } })).status).toBe(404);
    expect((await stats()).athletes).toBe(before - 1);
  });

  it("another device's withdrawal is refused by the server, and the item keeps waiting (a withdrawal is never parked, T1; the banner says it is waiting)", async () => {
    const A = newPhone(),
      B = newPhone();
    await withVideo(A);
    await A.run();
    B.queue = [
      { id: "withdrawal:9::", kind: "withdrawal", athleteId: "9", key: A.uids["1"], state: "pending", failures: 0 },
    ];
    const r = await B.run();
    expect(r.outcome).toBe("auth"); // 403 is a refusal of the key's right to do this
    expect(B.queue[0]).toMatchObject({ kind: "withdrawal", state: "waiting" });
    expect((await fetch(`${BASE}/v1/athletes/${A.uids["1"]}`, { headers: { "x-api-key": "ak" } })).status).toBe(200);
  });

  it("with the setting on, the phone's copy is deleted only after the server's matching confirmation; with it off it is kept", async () => {
    const off = newPhone();
    const v1 = await withVideo(off);
    await off.run();
    expect(off.blobs.has(v1.key)).toBe(true);
    const on = newPhone();
    on.deleteAfter = true;
    const v2 = await withVideo(on);
    expect(on.blobs.has(v2.key)).toBe(true);
    const r = await on.run();
    expect(r).toMatchObject({ uploaded: 1, deletedLocal: 1 });
    expect(on.blobs.has(v2.key)).toBe(false);
    expect(on.results["1:sit_ups"].attemptsHistory[0].video).toMatchObject({ uploaded: true, localDeleted: true });
    expect(fs.readdirSync(path.join(media, on.uids["1"])).filter(f => !f.endsWith(".part"))).toHaveLength(1); // and it really is on the server
  });

  it("a stored file that is not the size that was signed is not sent", async () => {
    const P = newPhone();
    const v = await withVideo(P);
    P.blobs.set(v.key, { blob: new Blob([VIDEO.subarray(0, 100)]), mime: "video/webm" });
    const r = await P.run();
    expect(r.uploaded).toBe(0);
    expect(r.problems.join(" ")).toMatch(/not the size that was signed/);
    expect(P.queue.find(i => i.kind === "video")).toMatchObject({ state: "failed" });
    expect(puts(P.requests)).toEqual([]);
  });

  it("a stored file of the right size but other bytes is caught by the server and nothing is kept", async () => {
    const P = newPhone();
    const v = await withVideo(P, "1", new Uint8Array(9000).fill(7));
    const bad = new Uint8Array(9000).fill(7);
    bad[4000] ^= 1;
    P.blobs.set(v.key, { blob: new Blob([bad]), mime: "video/webm" });
    const r = await P.run();
    expect(r.uploaded).toBe(0);
    expect(r.problems.join(" ")).toMatch(/could not be sent/);
    expect(P.queue.find(i => i.kind === "video")).toMatchObject({ state: "failed" });
    expect(
      fs.existsSync(path.join(media, P.uids["1"]))
        ? fs.readdirSync(path.join(media, P.uids["1"])).filter(f => !f.endsWith(".part"))
        : [],
    ).toEqual([]);
  });

  it("a video that is no longer on the phone is reported once and not retried", async () => {
    const P = newPhone();
    const v = await withVideo(P);
    P.blobs.delete(v.key);
    const r = await P.run();
    expect(r.problems.join(" ")).toMatch(/not stored on this phone/);
    expect(P.queue.find(i => i.kind === "video")).toMatchObject({ state: "failed" });
    P.requests.length = 0;
    await P.run();
    expect(P.requests).toEqual([]);
  });

  it("a run stops when told to (the camera screen opened) and the next run carries on with what is left", async () => {
    const P = newPhone();
    await withVideo(P);
    let calls = 0;
    const r = await P.run({ shouldStop: () => ++calls > 4 }); // the first checks pass; the stop comes before the video
    expect(r.outcome).toBe("stopped");
    expect(r.uploaded).toBe(0);
    expect(await P.run()).toMatchObject({ outcome: "done", uploaded: 1 });
  });

  it("an upload in progress stops between chunks when told to (the camera screen opened), is not counted as a failure, and the next run resumes from the server's offset", async () => {
    let putsSeen = 0;
    /** @type {ReturnType<typeof newPhone>} */ let P;
    P = newPhone({
      fetchFn: /** @type {any} */ (
        async (/** @type {string} */ url, /** @type {any} */ init) => {
          const r = await fetch(url, init);
          if (init.method === "PUT" && url.includes("/v1/uploads/") && ++putsSeen === 2) P.stop = true;
          return r;
        }
      ),
    });
    await withVideo(P);
    const first = await P.run();
    expect(first.outcome).toBe("stopped");
    expect(puts(P.requests)).toHaveLength(2);
    expect(P.queue.find(i => i.kind === "video")).toMatchObject({ state: "pending", failures: 0 }); // not a failure: no backoff, nothing recorded against it
    P.stop = false;
    P.requests.length = 0;
    const second = await P.run();
    expect(second).toMatchObject({ outcome: "done", uploaded: 1 });
    expect(puts(P.requests)).toHaveLength(Math.ceil((VIDEO.length - 2 * CHUNK) / CHUNK));
  });

  it("when another key is already registered for the device the results are still sent but videos are not, and the problem is told", async () => {
    const first = newPhone();
    await withVideo(first);
    await first.run();
    const second = makePhone({
      base: BASE,
      fetchFn: /** @type {any} */ (real),
      deviceId: first.deviceId,
      bridge: makeBridge(),
    }); // the same device id, another key
    await withVideo(second, "5");
    const r = await second.run();
    expect(r.athletes).toBe(1);
    expect(r.uploaded).toBe(0);
    expect(r.problems.join(" ")).toMatch(/signing key could not be registered \(KEY_CONFLICT\)/);
    expect(second.queue.filter(i => i.kind === "video")).toEqual([]);
    expect(second.log).toContainEqual(expect.objectContaining({ code: "SYNC_KEY_NOT_REGISTERED" }));
  });

  it("two athletes are sent in one request and both videos go up", async () => {
    const P = newPhone();
    await withVideo(P, "1");
    await withVideo(P, "2", new Uint8Array(12_000).fill(9));
    const r = await P.run();
    expect(r).toMatchObject({ outcome: "done", athletes: 2, uploaded: 2 });
    expect(P.requests.filter(x => x === "POST /v1/sync")).toHaveLength(1);
  });
});
