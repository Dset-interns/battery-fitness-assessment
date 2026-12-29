// The signed declaration that goes with every recorded attempt (Concept Note 7.3 and the engineering standards:
// integrity fails closed).
//
// What is signed: a small JSON document, written in a canonical form, that says WHO declared WHAT about WHICH
// recording:
// the athlete and the test and the attempt, when it was recorded, that the athlete (or the parent) and the
// assessor both confirmed the
// recording is live and unedited, the SHA-256 of the video bytes, the SHA-256 of the location sidecar (or the
// reason there is no fix),
// and the result. Because the video's hash is inside the signed document, one signature binds the video and the
// metadata together:
// changing a byte of either breaks it. The signature is ECDSA P-256 over the canonical bytes, made by a key that
// never leaves the Android Keystore; the server holds the matching public key and verifies. The signature is sent
// with the exact canonical bytes, so the server verifies those bytes and then reads them; it never has to rebuild
// the canonical form in another language.
//
// This module is pure: no DOM, no clock (the caller passes the time), no key material. The Keystore call is in the
// native bridge.

/**
 * Version of the document layout. Raise it when a field changes meaning, so an old document is never read as a
 * new one.
 */
export const DECLARATION_VERSION = 1;

/** Why a declaration could not be built or checked. */
export class DeclarationError extends Error {
  /** @param {string} code a stable identifier (DECL_...) @param {string} message */
  constructor(code, message) {
    super(message);
    this.name = "DeclarationError";
    this.code = code;
  }
}

/**
 * The canonical text of a JSON value: object keys sorted, no whitespace, strings as JSON.stringify writes them.
 * Throws on what has no stable form (undefined, NaN, Infinity, functions, symbols, BigInt, Dates, cycles) and
 * on non-ASCII object keys (their sort order differs between languages); string values may be any text.
 * @param {unknown} v
 * @returns {string}
 */
export function canonicalJson(v) {
  const seen = new Set();
  /** @param {unknown} x @returns {string} */
  const go = x => {
    if (x === null) return "null";
    switch (typeof x) {
      case "boolean":
        return x ? "true" : "false";
      case "number":
        if (!Number.isFinite(x)) throw new DeclarationError("DECL_NUMBER", `cannot write ${x}`);
        return JSON.stringify(x);
      case "string":
        return JSON.stringify(x);
      case "object": {
        if (seen.has(x)) throw new DeclarationError("DECL_CYCLE", "a document cannot contain itself");
        seen.add(x);
        let out;
        if (Array.isArray(x)) out = "[" + x.map(go).join(",") + "]";
        else {
          if (Object.getPrototypeOf(x) !== Object.prototype && Object.getPrototypeOf(x) !== null)
            throw new DeclarationError("DECL_TYPE", "only plain objects can be written");
          const keys = Object.keys(x).sort();
          for (const k of keys)
            if (!/^[\x20-\x7e]*$/.test(k)) throw new DeclarationError("DECL_KEY", `key "${k}" is not ASCII`);
          out =
            "{" +
            keys.map(k => JSON.stringify(k) + ":" + go(/** @type {Record<string, unknown>} */ (x)[k])).join(",") +
            "}";
        }
        seen.delete(x);
        return out;
      }
      default:
        throw new DeclarationError("DECL_TYPE", `cannot write a value of type ${typeof x}`);
    }
  };
  return go(v);
}

const HEX64 = /^[0-9a-f]{64}$/;

const TEST_KEYS = Object.freeze([
  "height",
  "weight",
  "sit_and_reach",
  "vertical_jump",
  "broad_jump",
  "medicine_ball_throw",
  "sprint_30m",
  "shuttle_run",
  "sit_ups",
  "endurance_run",
]);

/**
 * @typedef {object} DeclarationInput
 * @property {string} athleteLocalId
 * @property {string} testKey
 * @property {number} attemptNo
 * @property {number} recordedAtMs when the recording started, ms since the epoch
 * @property {boolean} athleteConfirmed the athlete, or the parent or guardian of a minor, confirmed the
 *   recording is live and unedited
 * @property {boolean} coachConfirmed the assessor confirmed they supervised it
 * @property {boolean} minor
 * @property {string} assessor the assessor's name
 * @property {{sha256: string, bytes: number, mime: string, durationSec: number}} video
 * @property {{sha256: string}|{noFix: string}} gps the hash of the location sidecar, or the reason there is no
 *   fix
 * @property {string} build app version and build date
 * @property {{value: number|null, unit: string, confidence: string}} [result]
 */

/**
 * Build the document to be signed. Fails closed: without both confirmations, without a well-formed video hash,
 * or without either a location hash or a stated reason for no fix, it throws and nothing is signed.
 * @param {DeclarationInput} i
 * @returns {Record<string, unknown>}
 */
export function buildDeclaration(i) {
  const need = (/** @type {boolean} */ ok, /** @type {string} */ code, /** @type {string} */ msg) => {
    if (!ok) throw new DeclarationError(code, msg);
  };
  need(
    i.athleteConfirmed === true,
    "DECL_NO_ATHLETE_CONFIRMATION",
    i.minor ? "the parent or guardian has not confirmed the recording" : "the athlete has not confirmed the recording",
  );
  need(i.coachConfirmed === true, "DECL_NO_COACH_CONFIRMATION", "the assessor has not confirmed the recording");
  need(
    typeof i.assessor === "string" && i.assessor.trim().length > 0,
    "DECL_NO_ASSESSOR",
    "the assessor's name is missing",
  );
  need(
    typeof i.athleteLocalId === "string" && i.athleteLocalId.length > 0,
    "DECL_NO_ATHLETE",
    "the athlete is missing",
  );
  need(TEST_KEYS.includes(i.testKey), "DECL_BAD_TEST", `unknown test "${i.testKey}"`);
  need(
    Number.isInteger(i.attemptNo) && i.attemptNo >= 1,
    "DECL_BAD_ATTEMPT",
    "the attempt number must be a whole number from 1",
  );
  need(Number.isFinite(i.recordedAtMs) && i.recordedAtMs > 0, "DECL_BAD_TIME", "the recording time is missing");
  const v = i.video;
  need(
    !!v && typeof v.sha256 === "string" && HEX64.test(v.sha256),
    "DECL_BAD_VIDEO_HASH",
    "the video hash must be 64 lowercase hex characters",
  );
  need(Number.isInteger(v.bytes) && v.bytes > 0, "DECL_BAD_VIDEO_SIZE", "the video is empty");
  need(typeof v.mime === "string" && v.mime.length > 0, "DECL_BAD_VIDEO_TYPE", "the video type is missing");
  need(
    Number.isFinite(v.durationSec) && v.durationSec >= 0,
    "DECL_BAD_VIDEO_DURATION",
    "the video duration is not a number",
  );
  const g = i.gps;
  const hasHash = !!g && "sha256" in g && typeof g.sha256 === "string" && HEX64.test(g.sha256);
  const hasNoFix = !!g && "noFix" in g && typeof g.noFix === "string" && g.noFix.trim().length > 0;
  need(
    hasHash !== hasNoFix,
    "DECL_BAD_GPS",
    "give either the location hash or the reason there is no fix, not both and not neither",
  );
  need(typeof i.build === "string" && i.build.length > 0, "DECL_NO_BUILD", "the app build is missing");
  return {
    v: DECLARATION_VERSION,
    athlete: i.athleteLocalId,
    test: i.testKey,
    attempt: i.attemptNo,
    recorded_at: new Date(i.recordedAtMs).toISOString(),
    declared: {
      athlete_or_guardian: true,
      assessor: i.assessor.trim(),
      minor: !!i.minor,
      text: "live, unedited attempt, supervised by the assessor",
    },
    video: { sha256: v.sha256, bytes: v.bytes, mime: v.mime, duration_s: Math.round(v.durationSec * 100) / 100 },
    gps: hasHash
      ? { sha256: /** @type {{sha256: string}} */ (g).sha256 }
      : { no_fix: /** @type {{noFix: string}} */ (g).noFix.trim() },
    build: i.build,
    ...(i.result ? { result: { value: i.result.value, unit: i.result.unit, confidence: i.result.confidence } } : {}),
  };
}

/**
 * The bytes that are signed: the canonical text of the document, as UTF-8.
 * @param {Record<string, unknown>} decl
 * @returns {Uint8Array}
 */
export const declarationBytes = decl => new TextEncoder().encode(canonicalJson(decl));

/**
 * Convert an ECDSA signature from ASN.1 DER (what the Android Keystore produces) to the 64 raw bytes r||s (what
 * Web Crypto verifies). Throws on anything that is not a well-formed P-256 signature.
 * @param {Uint8Array} der
 * @returns {Uint8Array}
 */
export function derToRaw(der) {
  const bad = (/** @type {string} */ why) => new DeclarationError("DECL_BAD_SIGNATURE", `malformed signature: ${why}`);
  let p = 0;
  const readLen = () => {
    const b = der[p++];
    if (b === undefined) throw bad("truncated");
    if (b < 0x80) return b;
    if (b !== 0x81) throw bad("length form");
    const l = der[p++];
    if (l === undefined || l < 0x80) throw bad("length form");
    return l;
  };
  if (der[p++] !== 0x30) throw bad("not a sequence");
  const seqLen = readLen();
  if (p + seqLen !== der.length) throw bad("length does not match");
  const out = new Uint8Array(64);
  for (let k = 0; k < 2; k++) {
    if (der[p++] !== 0x02) throw bad("not an integer");
    const len = readLen();
    if (len < 1 || p + len > der.length) throw bad("integer length");
    let int = der.subarray(p, p + len);
    p += len;
    if (int[0] & 0x80) throw bad("negative integer");
    // a minimal encoding has no spare leading zero
    while (int.length > 1 && int[0] === 0 && !(int[1] & 0x80)) int = int.subarray(1);
    if (int[0] === 0) int = int.subarray(1);
    if (int.length > 32) throw bad("integer too large");
    out.set(int, k * 32 + 32 - int.length);
  }
  if (p !== der.length) throw bad("trailing bytes");
  return out;
}

/** The inverse of derToRaw, for tests and for software keys. @param {Uint8Array} raw 64 bytes @returns {Uint8Array} */
export function rawToDer(raw) {
  if (raw.length !== 64) throw new DeclarationError("DECL_BAD_SIGNATURE", "a raw P-256 signature is 64 bytes");
  /** @param {Uint8Array} x */
  const int = x => {
    let i = 0;
    while (i < x.length - 1 && x[i] === 0) i++;
    let y = x.subarray(i);
    if (y[0] & 0x80) y = Uint8Array.from([0, ...y]);
    return Uint8Array.from([0x02, y.length, ...y]);
  };
  const r = int(raw.subarray(0, 32));
  const s = int(raw.subarray(32));
  const body = Uint8Array.from([...r, ...s]);
  return Uint8Array.from([0x30, body.length, ...body]);
}

/**
 * Verify a declaration's signature.
 * @param {{bytes: Uint8Array, signature: Uint8Array, publicKeyRaw: Uint8Array, subtle: SubtleCrypto}} a
 *   bytes: the canonical bytes that were signed; signature: DER (as the Keystore gives it) or 64 raw bytes;
 *   publicKeyRaw: the 65-byte uncompressed P-256 point the server holds for this device
 * @returns {Promise<{ok: boolean, reason: "bad_key"|"bad_signature"|null}>}
 */
export async function verifySignature({ bytes, signature, publicKeyRaw, subtle }) {
  let raw;
  try {
    raw = signature.length === 64 ? signature : derToRaw(signature);
  } catch {
    return { ok: false, reason: "bad_signature" };
  }
  let key;
  try {
    key = await subtle.importKey(
      "raw",
      /** @type {BufferSource} */ (publicKeyRaw),
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"],
    );
  } catch {
    return { ok: false, reason: "bad_key" };
  }
  const ok = await subtle.verify(
    { name: "ECDSA", hash: "SHA-256" },
    key,
    /** @type {BufferSource} */ (raw),
    /** @type {BufferSource} */ (bytes),
  );
  return ok ? { ok: true, reason: null } : { ok: false, reason: "bad_signature" };
}

/**
 * Check that a signed document really describes the files in hand: the video bytes hash to what it says, and so
 * does the location sidecar.
 * @param {Record<string, any>} decl a parsed declaration
 * @param {{videoSha256: string, videoBytes: number, gpsSha256?: string|null}} actual
 * @returns {{ok: boolean, problems: string[]}}
 */
export function checkBinding(decl, actual) {
  const problems = [];
  if (decl.v !== DECLARATION_VERSION) problems.push(`declaration version ${decl.v} is not ${DECLARATION_VERSION}`);
  if (!decl.video || decl.video.sha256 !== actual.videoSha256)
    problems.push("the video does not match the hash in the declaration");
  if (decl.video && decl.video.bytes !== actual.videoBytes)
    problems.push("the video size does not match the declaration");
  if (decl.gps && "sha256" in decl.gps) {
    if (decl.gps.sha256 !== actual.gpsSha256)
      problems.push("the location file does not match the hash in the declaration");
  } else if (!decl.gps || !decl.gps.no_fix)
    problems.push("the declaration has neither a location hash nor a reason for no fix");
  else if (actual.gpsSha256) problems.push("a location file is present but the declaration says there was no fix");
  return { ok: problems.length === 0, problems };
}
