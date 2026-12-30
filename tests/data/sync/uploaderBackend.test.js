// The phone's own code (signer, declaration, uploader) against the REAL backend, started as a child process: the
// cross-language end-to-end of block C and D.
// Skipped when the backend's virtual environment is not installed (npm run backend:setup).
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { spawn } from "node:child_process";
import { createHash, generateKeyPairSync, sign as nodeSign, webcrypto } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { signDeclaration } from "@src/integrity/signer.js";
import { sha256Blob } from "@src/integrity/sha256.js";
import { uploadFile } from "@src/sync/uploader.js";
import { backendPython } from "../../../tools/backend/py.mjs";

const ROOT = path.resolve(import.meta.dirname, "../../..");
const PY = backendPython(ROOT); // bin/python on macOS and Linux, Scripts\python.exe on Windows; null when the environment is not installed
const HAVE = PY !== null;
const PORT = 47500 + Math.floor(Math.random() * 400);
const BASE = `http://127.0.0.1:${PORT}`;
const DEV = { "x-api-key": "dk" },
  ADM = { "x-api-key": "ak" };
const DEVICE = "device-e2e-0001";
const subtle = /** @type {SubtleCrypto} */ (/** @type {unknown} */ (webcrypto.subtle));

/** @type {import("node:child_process").ChildProcess|null} */ let server = null;
/** @type {string} */ let media = "";

const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
const jwk = publicKey.export({ format: "jwk" });
const PUB = Buffer.concat([
  Buffer.from([4]),
  Buffer.from(String(jwk.x), "base64url"),
  Buffer.from(String(jwk.y), "base64url"),
]).toString("base64");
/** A bridge answering like the Android Keystore: DER signatures. */
const bridge = {
  ensureSigningKey: () => JSON.stringify({ ok: true, alias: "bfa_declaration_v1", publicKeyRaw: PUB }),
  signDeclaration: (/** @type {string} */ c) =>
    JSON.stringify({
      ok: true,
      signatureDer: nodeSign("sha256", Buffer.from(c, "base64"), { key: privateKey, dsaEncoding: "der" }).toString(
        "base64",
      ),
      publicKeyRaw: PUB,
    }),
};

const j = (
  /** @type {string} */ p,
  /** @type {any} */ body,
  /** @type {Record<string, string>} */ h = DEV,
  method = "POST",
) => fetch(BASE + p, { method, headers: { ...h, "content-type": "application/json" }, body: JSON.stringify(body) });
const VIDEO = new Uint8Array(30_000).map((_, i) => (i * 7 + (i >> 8)) & 255);

beforeAll(async () => {
  if (!PY) return;
  media = fs.mkdtempSync(path.join(os.tmpdir(), "bfa-media-"));
  server = spawn(PY, [path.join(ROOT, "backend/scripts/serve_test.py"), String(PORT), media], {
    stdio: ["ignore", "pipe", "inherit"],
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
  for (let i = 0; i < 50; i++) {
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

/**
 * Everything the phone does for one recorded attempt: register the key, sync the athlete and the signed attempt,
 * and return what the upload needs.
 * @param {Uint8Array} video
 * @param {string} athleteLocal
 */
async function syncAttempt(video, athleteLocal = "1") {
  const reg = await fetch(`${BASE}/v1/devices/${DEVICE}/signing-key`, {
    method: "PUT",
    headers: { ...DEV, "content-type": "application/json" },
    body: JSON.stringify({ public_key_raw: PUB, alias: "bfa_declaration_v1", hardware_backed: true }),
  });
  expect([200, 409]).toContain(reg.status);
  const blob = new Blob([/** @type {BlobPart} */ (video)]);
  const hash = await sha256Blob(blob);
  const signed = await signDeclaration({
    bridge,
    subtle,
    input: {
      athleteLocalId: athleteLocal,
      testKey: "sit_ups",
      attemptNo: 1,
      recordedAtMs: Date.UTC(2026, 11, 5, 9, 0, 0),
      athleteConfirmed: true,
      coachConfirmed: true,
      minor: false,
      assessor: "A. Coach",
      video: { sha256: hash, bytes: video.length, mime: "video/webm", durationSec: 45 },
      gps: { noFix: "consent_not_given" },
      build: "0.2.0",
      result: { value: 22, unit: "reps", confidence: "GREEN" },
    },
  });
  expect(signed.signed).toBe(true);
  if (!signed.signed) throw new Error("not signed");
  const body = {
    device_id: DEVICE,
    assessor: "A. Coach",
    app_version: "0.2.0",
    sent_at: "2026-12-05T09:05:00Z",
    athletes: [
      {
        local_id: athleteLocal,
        name: "Test Athlete",
        age_years: 20,
        gender: "F",
        school: "",
        id_type: "LOCAL",
        id_number: "",
        assessment_date: "2026-12-05",
        consent: {
          version: 2,
          signed_at: "2026-12-05T08:00:00Z",
          signer_name: "Test Athlete",
          relationship: "self",
          minor: false,
          items: { assess: true, video: true, data: true, parent_height: false, location: false },
          assessor: "A. Coach",
          signature_png_base64: null,
        },
      },
    ],
    results: [
      {
        athlete_local_id: athleteLocal,
        test_key: "sit_ups",
        attempts: [
          {
            attempt_id: `v:${athleteLocal}:sit_ups:1:abc`,
            attempt_no: 1,
            valid: true,
            value: 22,
            unit: "reps",
            confidence: "GREEN",
            method: "x",
            audit: [],
            reasons: [],
            video: { key: `v:${athleteLocal}:sit_ups:1:abc`, duration_s: 45, size_bytes: video.length },
            declaration: {
              signed: true,
              canonical: signed.canonical,
              signature_der: signed.signatureDer,
              public_key_raw: signed.publicKeyRaw,
            },
          },
        ],
      },
    ],
  };
  const r = await fetch(`${BASE}/v1/sync`, {
    method: "POST",
    headers: { ...DEV, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  expect(r.status).toBe(200);
  const uid = /** @type {any} */ (await r.json()).athlete_uids[athleteLocal];
  return { uid, blob, hash, key: `v:${athleteLocal}:sit_ups:1:abc` };
}

const job = (/** @type {any} */ s, /** @type {any} */ o = {}) => ({
  fetchFn: /** @type {any} */ (fetch),
  base: BASE,
  headers: DEV,
  athleteUid: s.uid,
  testKey: "sit_ups",
  kind: /** @type {const} */ ("video"),
  key: s.key,
  attemptId: s.key,
  mime: "video/webm",
  blob: s.blob,
  sha256: s.hash,
  chunkBytes: 8000,
  ...o,
});

describe.skipIf(!HAVE)("the phone's code against the real backend", () => {
  it("signs a declaration, syncs it, uploads the video in chunks and is confirmed with the same hash and size", async () => {
    const s = await syncAttempt(VIDEO, "1");
    const r = await uploadFile(job(s));
    expect(r).toMatchObject({
      ok: true,
      confirmed: true,
      serverCopy: { sha256: createHash("sha256").update(VIDEO).digest("hex"), bytes: VIDEO.length },
    });
    const stored = fs.readdirSync(path.join(media, s.uid)).filter(f => !f.endsWith(".part"));
    expect(stored).toHaveLength(1);
    expect(new Uint8Array(fs.readFileSync(path.join(media, s.uid, stored[0])))).toEqual(VIDEO);
  });
  it("uploading the same file again is answered as already stored (and confirmed), so a repeated sync does nothing twice", async () => {
    const s = await syncAttempt(VIDEO, "1");
    expect(await uploadFile(job(s))).toMatchObject({ ok: true, confirmed: true });
  });
  it("a video that is not the one the signed declaration names is refused before any byte is sent", async () => {
    const s = await syncAttempt(new Uint8Array(9000).fill(3), "2");
    const other = new Uint8Array(9000).fill(4);
    const r = await uploadFile(
      job(s, { blob: new Blob([other]), sha256: createHash("sha256").update(other).digest("hex") }),
    );
    expect(r).toMatchObject({ ok: false, status: 422 });
    expect(r.error).toMatch(/DECLARATION_MISMATCH/);
  });
  it("a file altered on the way is caught by the server at the end, and nothing is stored", async () => {
    const s = await syncAttempt(new Uint8Array(9000).fill(5), "3");
    const bad = new Uint8Array(9000).fill(5);
    bad[4000] ^= 1;
    // the phone claims the right hash (it hashed the original) but the bytes that arrive are altered
    const r = await uploadFile(job(s, { blob: new Blob([bad]) }));
    expect(r).toMatchObject({ ok: false, status: 422 });
    expect(r.error).toMatch(/HASH_MISMATCH/);
    expect(
      fs.existsSync(path.join(media, s.uid))
        ? fs.readdirSync(path.join(media, s.uid)).filter(f => !f.endsWith(".part"))
        : [],
    ).toEqual([]);
  });
  it("a declaration signed by a key the device did not register is not verified, so its video is refused", async () => {
    const other = generateKeyPairSync("ec", { namedCurve: "P-256" }),
      oj = other.publicKey.export({ format: "jwk" });
    const opub = Buffer.concat([
      Buffer.from([4]),
      Buffer.from(String(oj.x), "base64url"),
      Buffer.from(String(oj.y), "base64url"),
    ]).toString("base64");
    const rogue = {
      ensureSigningKey: () => JSON.stringify({ ok: true, publicKeyRaw: opub }),
      signDeclaration: (/** @type {string} */ c) =>
        JSON.stringify({
          ok: true,
          signatureDer: nodeSign("sha256", Buffer.from(c, "base64"), {
            key: other.privateKey,
            dsaEncoding: "der",
          }).toString("base64"),
          publicKeyRaw: opub,
        }),
    };
    const video = new Uint8Array(5000).fill(9),
      hash = createHash("sha256").update(video).digest("hex");
    const signed = await signDeclaration({
      bridge: rogue,
      subtle,
      input: {
        athleteLocalId: "4",
        testKey: "sit_ups",
        attemptNo: 1,
        recordedAtMs: Date.UTC(2026, 11, 5),
        athleteConfirmed: true,
        coachConfirmed: true,
        minor: false,
        assessor: "A",
        video: { sha256: hash, bytes: 5000, mime: "video/webm", durationSec: 1 },
        gps: { noFix: "x" },
        build: "b",
      },
    });
    if (!signed.signed) throw new Error("not signed");
    await syncAttempt(VIDEO, "1"); // registers the device's real key first
    const body = {
      device_id: DEVICE,
      assessor: "A",
      app_version: "t",
      sent_at: "2026-12-05T09:05:00Z",
      athletes: [
        {
          local_id: "4",
          name: "Rita Rao",
          age_years: 20,
          gender: "F",
          school: "",
          id_type: "LOCAL",
          id_number: "",
          assessment_date: "2026-12-05",
          consent: {
            version: 2,
            signed_at: "2026-12-05T08:00:00Z",
            signer_name: "Rita Rao",
            relationship: "self",
            minor: false,
            items: { assess: true, video: true, data: true, parent_height: false, location: false },
            assessor: "A",
            signature_png_base64: null,
          },
        },
      ],
      results: [
        {
          athlete_local_id: "4",
          test_key: "sit_ups",
          attempts: [
            {
              attempt_id: "rogue",
              attempt_no: 1,
              valid: true,
              value: 1,
              unit: "reps",
              confidence: "GREEN",
              method: "",
              audit: [],
              video: { key: "rogue", size_bytes: 5000 },
              declaration: {
                signed: true,
                canonical: signed.canonical,
                signature_der: signed.signatureDer,
                public_key_raw: signed.publicKeyRaw,
              },
            },
          ],
        },
      ],
    };
    const r = await fetch(`${BASE}/v1/sync`, {
      method: "POST",
      headers: { ...DEV, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const rj = /** @type {any} */ (await r.json());
    expect(r.status, JSON.stringify(rj).slice(0, 300)).toBe(200);
    const uid = rj.athlete_uids["4"];
    const up = await uploadFile({
      fetchFn: /** @type {any} */ (fetch),
      base: BASE,
      headers: DEV,
      athleteUid: uid,
      testKey: "sit_ups",
      kind: "video",
      key: "rogue",
      attemptId: "rogue",
      mime: "video/webm",
      blob: new Blob([video]),
      sha256: hash,
    });
    expect(up).toMatchObject({ ok: false, status: 422 });
    expect(up.error).toMatch(/KEY_NOT_REGISTERED/);
  });
  it("an unsigned attempt's video is refused with the reason the phone gave", async () => {
    await syncAttempt(VIDEO, "1");
    const video = new Uint8Array(3000).fill(2),
      hash = createHash("sha256").update(video).digest("hex");
    const body = {
      device_id: DEVICE,
      assessor: "A",
      app_version: "t",
      sent_at: "2026-12-05T09:05:00Z",
      athletes: [
        {
          local_id: "5",
          name: "Rita Rao",
          age_years: 20,
          gender: "F",
          school: "",
          id_type: "LOCAL",
          id_number: "",
          assessment_date: "2026-12-05",
          consent: {
            version: 2,
            signed_at: "2026-12-05T08:00:00Z",
            signer_name: "Rita Rao",
            relationship: "self",
            minor: false,
            items: { assess: true, video: true, data: true, parent_height: false, location: false },
            assessor: "A",
            signature_png_base64: null,
          },
        },
      ],
      results: [
        {
          athlete_local_id: "5",
          test_key: "sit_ups",
          attempts: [
            {
              attempt_id: "u1",
              attempt_no: 1,
              valid: true,
              value: 1,
              unit: "reps",
              confidence: "GREEN",
              method: "",
              audit: [],
              video: { key: "u1", size_bytes: 3000 },
              declaration: { signed: false, reason: "NO_BRIDGE" },
            },
          ],
        },
      ],
    };
    const r5 = await fetch(`${BASE}/v1/sync`, {
      method: "POST",
      headers: { ...DEV, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const rj5 = /** @type {any} */ (await r5.json());
    expect(r5.status, JSON.stringify(rj5).slice(0, 300)).toBe(200);
    const uid = rj5.athlete_uids["5"];
    const up = await uploadFile({
      fetchFn: /** @type {any} */ (fetch),
      base: BASE,
      headers: DEV,
      athleteUid: uid,
      testKey: "sit_ups",
      kind: "video",
      key: "u1",
      attemptId: "u1",
      mime: "video/webm",
      blob: new Blob([video]),
      sha256: hash,
    });
    expect(up).toMatchObject({ ok: false, status: 422 });
    expect(up.error).toMatch(/UNSIGNED_NO_BRIDGE/);
  });
  it("a per-device token issued by the admin works for its device only", async () => {
    const tok = /** @type {any} */ (
      await (await j("/v1/admin/devices", { device_id: DEVICE, label: "e2e" }, ADM)).json()
    ).token;
    const h = { "x-api-key": tok };
    const ok = await fetch(`${BASE}/v1/sync`, {
      method: "POST",
      headers: { ...h, "content-type": "application/json" },
      body: JSON.stringify({
        device_id: DEVICE,
        assessor: "",
        app_version: "t",
        sent_at: "2026-12-05T09:05:00Z",
        athletes: [],
        results: [],
      }),
    });
    const other = await fetch(`${BASE}/v1/sync`, {
      method: "POST",
      headers: { ...h, "content-type": "application/json" },
      body: JSON.stringify({
        device_id: "device-other-01",
        assessor: "",
        app_version: "t",
        sent_at: "2026-12-05T09:05:00Z",
        athletes: [],
        results: [],
      }),
    });
    expect([ok.status, other.status]).toEqual([200, 403]);
  });
});
