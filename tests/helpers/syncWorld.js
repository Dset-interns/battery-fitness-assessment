// A phone for the sync tests: athletes with a signed consent, results with signed videos, the stored files, the queue
// and the marks the server's answers leave. It wires
// the real modules (runner, media items, fingerprints, attempt rows) to in-memory state exactly the way the page
// wires them to its own, so a test of a run is a test of the rules.
// Synthetic data only: the "videos" are bytes made up here.
import { createHash, generateKeyPairSync, sign as nodeSign, webcrypto } from "node:crypto";
import { signDeclaration } from "@src/integrity/signer.js";
import { declarationOut } from "@src/sync/attemptRows.js";
import { athleteFingerprint } from "@src/sync/fingerprint.js";
import { mediaItemsFor, markUploaded } from "@src/sync/mediaItems.js";
import { runSync } from "@src/sync/runner.js";

export const subtle = /** @type {SubtleCrypto} */ (/** @type {unknown} */ (webcrypto.subtle));
export const sha256Hex = (/** @type {Uint8Array} */ b) => createHash("sha256").update(b).digest("hex");

/**
 * A software stand-in for the Android Keystore bridge: a P-256 key and DER signatures, the same answers the real
 * bridge gives.
 */
export function makeBridge() {
  const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const jwk = publicKey.export({ format: "jwk" });
  const pub = Buffer.concat([
    Buffer.from([4]),
    Buffer.from(String(jwk.x), "base64url"),
    Buffer.from(String(jwk.y), "base64url"),
  ]).toString("base64");
  return {
    publicKeyRaw: pub,
    ensureSigningKey: () =>
      JSON.stringify({
        ok: true,
        alias: "bfa_declaration_v1",
        publicKeyRaw: pub,
        hardwareBacked: false,
        strongBox: false,
      }),
    signDeclaration: (/** @type {string} */ c) =>
      JSON.stringify({
        ok: true,
        signatureDer: nodeSign("sha256", Buffer.from(c, "base64"), { key: privateKey, dsaEncoding: "der" }).toString(
          "base64",
        ),
        publicKeyRaw: pub,
      }),
  };
}

/**
 * @param {{base: string, headers?: Record<string, string>, deviceId?: string, fetchFn:
 * import("@src/sync/uploader.js").FetchFn, bridge?: ReturnType<typeof makeBridge>|null, startAt?: number}} o
 */
export function makePhone(o) {
  const deviceId = o.deviceId ?? "device-e2e-0001",
    bridge = o.bridge === undefined ? makeBridge() : o.bridge;
  const clock = { t: o.startAt ?? 1_800_000_000_000 };
  const P = {
    deviceId,
    bridge,
    clock,
    /** @type {any[]} */ athletes: [],
    /** @type {Record<string, any>} */ results: {},
    /** @type {Map<string, {blob: Blob, mime: string}>} */ blobs: new Map(),
    /** @type {any[]} */ queue: [],
    /** @type {Record<string, string>} */ sent: {},
    /** @type {Record<string, string>} */ uids: {},
    deleteAfter: false,
    online: true,
    stop: false,
    keyFor: "",
    /** @type {any[]} */ log: [],
    /** @type {string[]} */ requests: [],
    registered: 0,
    /** Add an athlete with a signed consent (adult). @param {string} id @param {string} [name] */
    addAthlete(id, name = "Test Athlete") {
      P.athletes.push({
        id,
        name,
        age: 20,
        gender: "F",
        school: "",
        consent: {
          v: 2,
          at: 1_796_000_000_000,
          signer: name,
          rel: "self",
          minor: false,
          items: { assess: true, video: true, data: true, parentHeight: false, location: false },
          assessor: "Test Assessor",
        },
      });
    },
    /**
     * A result of one test whose best attempt has a stored video and a declaration signed by the phone's key (or
     * unsigned).
     * @param {string} athleteId @param {string} testKey @param {Uint8Array} video @param {{signed?: boolean, value?:
     * number}} [opt]
     */
    async addVideoResult(athleteId, testKey, video, { signed = true, value = 22 } = {}) {
      const key = `v:${athleteId}:${testKey}:1:abc`,
        hash = sha256Hex(video);
      /** @type {any} */ let declaration;
      if (signed && bridge) {
        const r = await signDeclaration({
          bridge,
          subtle,
          input: {
            athleteLocalId: athleteId,
            testKey,
            attemptNo: 1,
            recordedAtMs: Date.UTC(2026, 11, 9, 9, 0, 0),
            athleteConfirmed: true,
            coachConfirmed: true,
            minor: false,
            assessor: "Test Assessor",
            video: { sha256: hash, bytes: video.length, mime: "video/webm", durationSec: 45 },
            gps: { noFix: "consent_not_given" },
            build: "0.2.0",
            result: { value, unit: "reps", confidence: "GREEN" },
          },
        });
        if (!r.signed) throw new Error("not signed: " + r.reason);
        declaration = {
          signed: true,
          canonical: r.canonical,
          signatureDer: r.signatureDer,
          publicKeyRaw: r.publicKeyRaw,
          videoSha256: hash,
        };
      } else declaration = { signed: false, reason: "NO_BRIDGE", videoSha256: hash };
      const attempt = {
        valid: true,
        value,
        unit: "reps",
        confidence: "GREEN",
        method: "x",
        audit: [],
        reasons: [],
        video: { key, sizeBytes: video.length, durationSec: 45 },
        declaration,
      };
      P.results[`${athleteId}:${testKey}`] = { ...attempt, attemptsHistory: [attempt] };
      P.blobs.set(key, { blob: new Blob([/** @type {BlobPart} */ (video)]), mime: "video/webm" });
      return { key, hash, attempt };
    },
    /** The athletes whose record differs from what the server last received. */
    changed: () =>
      P.athletes
        .map(a => ({
          id: a.id,
          fp: athleteFingerprint(
            a,
            Object.keys(P.results)
              .filter(k => k.startsWith(a.id + ":"))
              .sort()
              .map(k => P.results[k]),
          ),
        }))
        .filter(c => P.sent[c.id] !== c.fp),
    /** @param {string[]} ids */
    async buildBatch(ids) {
      const athletes = [],
        results = [];
      for (const id of ids) {
        const a = P.athletes.find(x => x.id === id);
        if (!a) continue;
        athletes.push({
          local_id: a.id,
          name: a.name,
          age_years: a.age,
          gender: a.gender,
          school: "",
          id_type: "LOCAL",
          id_number: "",
          assessment_date: "2026-12-09",
          consent: {
            version: 2,
            signed_at: new Date(a.consent.at).toISOString(),
            signer_name: a.name,
            relationship: "self",
            minor: false,
            items: { assess: true, video: true, data: true, parent_height: false, location: false },
            assessor: "Test Assessor",
            signature_png_base64: null,
          },
        });
        for (const k of Object.keys(P.results).filter(k => k.startsWith(a.id + ":"))) {
          const r = P.results[k],
            testKey = k.slice(a.id.length + 1);
          results.push({
            athlete_local_id: a.id,
            test_key: testKey,
            attempts: (r.attemptsHistory || [r]).map((/** @type {any} */ h, /** @type {number} */ i) => ({
              attempt_id: h.video.key,
              attempt_no: i + 1,
              valid: h.valid,
              value: h.value,
              unit: h.unit,
              confidence: h.confidence,
              method: "x",
              audit: [],
              reasons: [],
              video: { key: h.video.key, duration_s: 45, size_bytes: h.video.sizeBytes },
              declaration: declarationOut(h.declaration),
            })),
          });
        }
      }
      return {
        device_id: deviceId,
        assessor: "Test Assessor",
        app_version: "0.2.0",
        sent_at: new Date(clock.t).toISOString(),
        athletes,
        results,
      };
    },
    /**
     * The dependencies of a run, wired to this phone.
     * @param {Partial<import("@src/sync/runner.js").SyncDeps>} [over]
     * @returns {import("@src/sync/runner.js").SyncDeps}
     */
    deps(over = {}) {
      const headers = o.headers ?? { "x-api-key": "dk" };
      return {
        base: o.base,
        headers,
        deviceId,
        now: () => clock.t,
        random: () => 0.5,
        online: () => P.online,
        shouldStop: () => P.stop,
        fetchFn: async (url, init) => {
          P.requests.push(`${init.method} ${url.replace(o.base, "")}`);
          return o.fetchFn(url, init);
        },
        getQueue: () => P.queue,
        setQueue: q => {
          P.queue = q;
        },
        async registerKey() {
          if (!bridge) return { ok: true };
          const r = JSON.parse(bridge.ensureSigningKey());
          const tag = o.base + "|" + r.publicKeyRaw;
          if (P.keyFor === tag) return { ok: true };
          const res = await o
            .fetchFn(`${o.base}/v1/devices/${deviceId}/signing-key`, {
              method: "PUT",
              headers: { ...headers, "content-type": "application/json" },
              body: JSON.stringify({ public_key_raw: r.publicKeyRaw, alias: r.alias, hardware_backed: false }),
            })
            .catch(() => null);
          if (!res) return { ok: false, retry: true };
          if (res.status === 200) {
            P.keyFor = tag;
            P.registered++;
            return { ok: true };
          }
          if (res.status === 409) return { ok: false, code: "KEY_CONFLICT" };
          if (res.status === 401 || res.status === 403) return { ok: false, auth: true };
          return { ok: false, retry: res.status >= 500, code: "HTTP_" + res.status };
        },
        changedAthletes: () => P.changed(),
        buildBatch: ids => P.buildBatch(/** @type {string[]} */ (ids)),
        onBatchSent: s => {
          Object.assign(P.sent, s.fps);
          Object.assign(P.uids, s.uids);
        },
        mediaCandidates: () =>
          P.athletes
            .filter(a => P.uids[a.id])
            .flatMap(a =>
              mediaItemsFor({
                athleteId: a.id,
                results: Object.fromEntries(
                  Object.keys(P.results)
                    .filter(k => k.startsWith(a.id + ":"))
                    .map(k => [k.slice(a.id.length + 1), P.results[k]]),
                ),
                permitted: () => 3,
                weightPhoto: null,
              }),
            ),
        uidOf: id => P.uids[String(id)],
        loadBlob: async item => P.blobs.get(String(item.key)) ?? null,
        onUploaded: async (item, { mayDeleteLocal }) => {
          const deleteIt = P.deleteAfter && mayDeleteLocal; // the assessor's choice, and only on the server's matching confirmation
          markUploaded(
            {
              results: Object.fromEntries(
                Object.keys(P.results)
                  .filter(k => k.startsWith(item.athleteId + ":"))
                  .map(k => [k.slice(String(item.athleteId).length + 1), P.results[k]]),
              ),
            },
            item,
            { now: clock.t, localDeleted: deleteIt },
          );
          if (deleteIt) P.blobs.delete(String(item.key));
          return deleteIt;
        },
        log: e => {
          P.log.push(e);
        },
        ...over,
      };
    },
    run: (/** @type {Partial<import("@src/sync/runner.js").SyncDeps>} */ over = {}) => runSync(P.deps(over)),
    advance(/** @type {number} */ ms) {
      clock.t += ms;
    },
  };
  return P;
}
