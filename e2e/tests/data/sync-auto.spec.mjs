// Background sync in the real page against the REAL backend (a child process): when the connection comes back the
// athlete, the result and the signed video reach the
// server by themselves; the server's own checks (signed declaration, hash and size) pass; the video is deleted from
// the phone only if the assessor chose that; a removed
// athlete is erased on the server. Synthetic data only: the "video" is bytes made up in the page. No camera, no
// ffmpeg. Skipped when the backend environment is missing.
import { test, expect } from "../../helpers/fixtures.mjs";
import { STATE_KEY, readState } from "../../helpers/app.mjs";
import { seedState, storedVideoSize } from "../../helpers/seed.mjs";
import { installTestKeystore } from "../../helpers/keystore.mjs";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { backendPython } from "../../../tools/backend/py.mjs";

const ROOT = path.resolve(import.meta.dirname, "../../..");
const PY = backendPython(ROOT);
const PORT = 47700 + Math.floor(Math.random() * 90);
const BASE = `http://127.0.0.1:${PORT}`;

test.skip(!PY, "the backend environment is not installed (npm run backend:setup)");
test.setTimeout(120_000);
test.use({ bypassCSP: true }); // the page's policy only allows https: servers; this test server is plain http on the loopback

/** @type {import("node:child_process").ChildProcess|null} */ let server = null;
let media = "";

test.beforeAll(async () => {
  if (!PY) return;
  media = fs.mkdtempSync(path.join(os.tmpdir(), "bfa-e2e-sync-"));
  server = spawn(PY, [path.join(ROOT, "backend/scripts/serve_test.py"), String(PORT), media], {
    stdio: ["ignore", "pipe", "inherit"],
    env: { ...process.env, BFA_CHUNK_BYTES: "8000" },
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
});
test.afterAll(() => {
  server?.kill();
  if (media) fs.rmSync(media, { recursive: true, force: true });
});

const admin = (/** @type {string} */ p) => fetch(BASE + p, { headers: { "x-api-key": "ak" } });

/**
 * A page that has an athlete with a signed consent and one result with a stored video whose declaration was signed
 * through the test keystore, with the server and its key set.
 * @param {import("@playwright/test").Page} page
 * @param {{deleteAfter?: boolean, key?: string, route?: string}} [o]
 */
async function prepare(page, o = {}) {
  await installTestKeystore(page);
  await page.goto("/index.html");
  const made = await page.evaluate(async () => {
    const bytes = new Uint8Array(30_000).map((_, i) => (i * 13 + (i >> 7)) & 255),
      blob = new Blob([bytes], { type: "video/webm" });
    const sha = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)))
      .map(x => x.toString(16).padStart(2, "0"))
      .join("");
    const key = "v:1:sit_ups:1:e2e";
    const modulePath = "/src/integrity/signer.js"; // a variable, so the type check does not look for a file by this absolute web path
    const { signDeclaration } = await import(modulePath);
    const r = await signDeclaration({
      bridge: /** @type {any} */ (window).AndroidBridge,
      subtle: crypto.subtle,
      input: {
        athleteLocalId: "1",
        testKey: "sit_ups",
        attemptNo: 1,
        recordedAtMs: Date.now(),
        athleteConfirmed: true,
        coachConfirmed: true,
        minor: false,
        assessor: "Test Assessor",
        video: { sha256: sha, bytes: bytes.length, mime: "video/webm", durationSec: 45 },
        gps: { noFix: "consent_not_given" },
        build: "0.2.0",
        result: { value: 22, unit: "reps", confidence: "GREEN" },
      },
    });
    if (!r.signed) throw new Error("not signed: " + r.reason);
    await new Promise((res, rej) => {
      const q = indexedDB.open("bfa_media", 1);
      q.onupgradeneeded = () => q.result.createObjectStore("media");
      q.onsuccess = () => {
        const tx = q.result.transaction("media", "readwrite");
        tx.objectStore("media").put(
          {
            blob,
            mime: "video/webm",
            durationSec: 45,
            sizeBytes: bytes.length,
            athleteId: 1,
            testKey: "sit_ups",
            attemptNo: 1,
          },
          key,
        );
        tx.oncomplete = () => res(null);
        tx.onerror = () => rej(tx.error);
      };
      q.onerror = () => rej(q.error);
    });
    return {
      key,
      sha,
      size: bytes.length,
      declaration: {
        signed: true,
        canonical: r.canonical,
        signatureDer: r.signatureDer,
        publicKeyRaw: r.publicKeyRaw,
        videoSha256: sha,
      },
    };
  });
  const entry = {
    valid: true,
    value: 22,
    unit: "reps",
    confidence: "GREEN",
    reasons: [],
    method: { code: "METHOD_SITUPS" },
    audit: [],
    video: {
      key: made.key,
      sizeBytes: made.size,
      durationSec: 45,
      decl: { v: 1, athlete: "Sample Athlete", minor: false, assessor: "Test Assessor", at: Date.now() },
    },
    declaration: made.declaration,
  };
  const state = /** @type {any} */ (
    seedState({
      lang: "en",
      testKey: "sit_ups",
      results: { "1:sit_ups": { ...entry, attemptsHistory: [{ ...entry }] } },
    })
  );
  state.athletes[0].age = 20;
  state.route = o.route ?? "cell";
  state.sync = {
    url: BASE,
    key: o.key ?? "dk",
    media: true,
    auto: true,
    deleteAfter: !!o.deleteAfter,
    last: null,
    uids: {},
    queue: [],
    sent: {},
    keyFor: "",
  };
  await page.evaluate(
    ([k, s]) => localStorage.setItem(String(k), JSON.stringify(s)),
    /** @type {[string, object]} */ ([STATE_KEY, state]),
  );
  await page.reload();
  return made;
}

/** @param {import("@playwright/test").Page} page */
const syncState = async page => /** @type {any} */ ((await readState(page)).sync);
/** The stored files of an athlete on the server. @param {string} uid */
const serverFiles = uid =>
  fs.existsSync(path.join(media, uid)) ? fs.readdirSync(path.join(media, uid)).filter(f => !f.endsWith(".part")) : [];

test("when the connection comes back, the athlete, the result and the signed video reach the server by themselves, and nothing is sent twice", async ({
  page,
  context,
  watch,
}) => {
  watch.tolerate.push(/ERR_INTERNET_DISCONNECTED/);
  await context.setOffline(false);
  const made = await prepare(page);
  await context.setOffline(true); // no connection: the timers run, nothing can be sent
  await page.waitForTimeout(500);
  expect((await syncState(page)).uids).toEqual({});
  const seen = /** @type {string[]} */ ([]);
  page.on("request", r => {
    if (r.url().startsWith(BASE)) seen.push(`${r.method()} ${new URL(r.url()).pathname}`);
  });
  await context.setOffline(false); // the "online" event
  await expect
    .poll(
      async () =>
        (await syncState(page)).queue.length === 0 &&
        Object.keys((await syncState(page)).uids).length === 1 &&
        (await readState(page)).results["1:sit_ups"].attemptsHistory[0].video.uploaded === true,
      { timeout: 40_000 },
    )
    .toBe(true);
  const s = await syncState(page);
  const uid = s.uids["1"];
  expect((await admin(`/v1/athletes/${uid}`)).status).toBe(200);
  const files = serverFiles(uid);
  expect(files).toHaveLength(1);
  expect(
    createHash("sha256")
      .update(fs.readFileSync(path.join(media, uid, files[0])))
      .digest("hex"),
  ).toBe(made.sha); // the server holds exactly the bytes that were signed
  expect(s.last).toMatchObject({ athletes: 1, attempts: 1, media: 1 });
  expect(seen.filter(x => x === "POST /v1/sync")).toHaveLength(1);
  expect(seen.filter(x => x.startsWith("PUT /v1/uploads/"))).toHaveLength(Math.ceil(made.size / 8000));
  expect(await storedVideoSize(page, made.key)).toBe(made.size); // the setting is off: the phone keeps its copy
  // a later pass finds nothing to send
  seen.length = 0;
  await page.waitForTimeout(1500);
  expect(seen).toEqual([]);
});

test("with 'delete after the server confirms' on, the video leaves the phone only after the confirmation, and the report says so", async ({
  page,
}) => {
  const made = await prepare(page, { deleteAfter: true });
  await expect
    .poll(async () => (await readState(page)).results["1:sit_ups"].attemptsHistory[0].video.localDeleted === true, {
      timeout: 40_000,
    })
    .toBe(true);
  const uid = (await syncState(page)).uids["1"];
  expect(serverFiles(uid)).toHaveLength(1); // it is on the server ...
  expect(await storedVideoSize(page, made.key)).toBeNull(); // ... and gone from the phone
  const v = (await readState(page)).results["1:sit_ups"].attemptsHistory[0].video;
  expect(v).toMatchObject({ uploaded: true, localDeleted: true, sizeBytes: made.size });
});

test("a key the server refuses is reported, nothing is lost, and a retry with the right key sends everything", async ({
  page,
  watch,
}) => {
  watch.tolerate.push(/401 \(Unauthorized\)/); // the refusal is the point of this test; Chrome logs every 401 as a console error
  const made = await prepare(page, { key: "wrong-key", route: "login" });
  await expect
    .poll(async () => (await syncState(page)).queue.some((/** @type {any} */ i) => i.state === "failed"), {
      timeout: 40_000,
    })
    .toBe(true);
  expect(Object.keys((await syncState(page)).uids)).toEqual([]);
  await expect(page.locator("#syncMsg")).toContainText("The server refused the key");
  expect(await storedVideoSize(page, made.key)).toBe(made.size);
  await page.locator("#sy-key").fill("dk");
  await page.locator('[data-act="syncnow"]').click(); // "Sync now" retries what failed
  await expect
    .poll(
      async () => Object.keys((await syncState(page)).uids).length === 1 && (await syncState(page)).queue.length === 0,
      { timeout: 40_000 },
    )
    .toBe(true);
  await expect(page.locator("#syncMsg")).toContainText(/Everything is sent|Last sync/);
});

test("removing an athlete while offline waits, and erases the server's copy as soon as the phone is online", async ({
  page,
  context,
  watch,
}) => {
  watch.tolerate.push(/ERR_INTERNET_DISCONNECTED/);
  await prepare(page, { route: "setup" });
  await expect
    .poll(
      async () => {
        const s = await syncState(page);
        return Object.keys(s.uids).length === 1 && s.queue.length === 0;
      },
      { timeout: 40_000 },
    )
    .toBe(true);
  const uid = (await syncState(page)).uids["1"];
  expect((await admin(`/v1/athletes/${uid}`)).status).toBe(200);
  await context.setOffline(true);
  await page.locator('[data-act="mode"][data-v="indiv"]').click(); // Remove is on the row in the One person list
  await page.locator('[data-act="rmath"][data-a="1"]').click();
  await page.locator('[data-act="rmconfirm"]').click();
  await expect.poll(async () => (await syncState(page)).queue.length).toBe(1);
  expect((await syncState(page)).queue[0]).toMatchObject({ kind: "withdrawal", key: uid, state: "pending" });
  expect((await readState(page)).athletes).toHaveLength(0); // gone from the phone at once
  expect((await admin(`/v1/athletes/${uid}`)).status).toBe(200); // not yet on the server: there is no connection
  await context.setOffline(false);
  await expect.poll(async () => (await admin(`/v1/athletes/${uid}`)).status, { timeout: 40_000 }).toBe(404);
  await expect.poll(async () => (await syncState(page)).queue.length, { timeout: 10_000 }).toBe(0);
  expect(serverFiles(uid)).toEqual([]); // the video went with it
});
