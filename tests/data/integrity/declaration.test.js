// The signed declaration: canonical form, fail-closed building, DER signatures, verification, and tamper tests with a
// software P-256 key
// standing in for the Android Keystore key. No video, no person.
import { describe, it, expect, beforeAll } from "vitest";
import fc from "fast-check";
import { webcrypto } from "node:crypto";
import {
  canonicalJson,
  buildDeclaration,
  declarationBytes,
  verifySignature,
  checkBinding,
  DeclarationError,
  DECLARATION_VERSION,
} from "@src/integrity/declaration.js";
import { derToRaw, rawToDer } from "@src/integrity/signatureFormat.js";

// Node's webcrypto types differ from the DOM's that the src is written against; the objects behave the same, so cast
// once, here.
const subtle = /** @type {SubtleCrypto} */ (/** @type {unknown} */ (webcrypto.subtle));
/** ECDSA P-256 / SHA-256 signature of `data`. @param {CryptoKey} privateKey @param {Uint8Array} data */
const sign = async (privateKey, data) =>
  new Uint8Array(
    await subtle.sign({ name: "ECDSA", hash: "SHA-256" }, privateKey, /** @type {Uint8Array<ArrayBuffer>} */ (data)),
  );
/** @param {string} c */
const H = c => c.repeat(64);
/**
 * A complete, valid declaration input. `o` overrides fields, and is deliberately loose: the tests pass wrong values
 * (a string for a boolean,
 * a missing hash, NaN) to see the builder refuse them.
 * @param {Record<string, any>} [o]
 * @returns {import("@src/integrity/declaration.js").DeclarationInput}
 */
const input = (o = {}) => ({
  athleteLocalId: "17",
  testKey: "sprint_30m",
  attemptNo: 2,
  recordedAtMs: Date.UTC(2026, 11, 5, 9, 30, 15, 250),
  athleteConfirmed: true,
  coachConfirmed: true,
  minor: true,
  assessor: "  A. Coach ",
  video: { sha256: H("a"), bytes: 1234567, mime: "video/mp4", durationSec: 14.3456 },
  gps: { sha256: H("b") },
  build: "0.2.0 · 2026-12-05",
  result: { value: 5.43, unit: "s", confidence: "AMBER" },
  ...o,
});

describe("canonicalJson", () => {
  it("sorts keys and writes no whitespace", () => {
    expect(canonicalJson({ b: 1, a: [true, null, "x"], c: { z: 0, y: -1.5 } })).toBe(
      '{"a":[true,null,"x"],"b":1,"c":{"y":-1.5,"z":0}}',
    );
  });
  it("gives the same text whatever the order the keys were added in (property)", () => {
    fc.assert(
      fc.property(fc.dictionary(fc.stringMatching(/^[a-z]{1,6}$/), fc.integer(), { maxKeys: 8 }), o => {
        const rev = Object.fromEntries(Object.entries(o).reverse());
        return canonicalJson(o) === canonicalJson(rev);
      }),
      { numRuns: 100 },
    );
  });
  it("is valid JSON that reads back to the same value (property)", () => {
    fc.assert(
      fc.property(fc.jsonValue(), v => {
        const t = canonicalJson(v);
        return canonicalJson(JSON.parse(t)) === t;
      }),
      { numRuns: 200 },
    );
  });
  it("writes text exactly as JSON does: quotes, control characters, non-ASCII", () => {
    expect(canonicalJson('a"b\néह')).toBe(JSON.stringify('a"b\néह'));
  });
  it("refuses what has no stable form", () => {
    for (const bad of [undefined, NaN, Infinity, () => 1, Symbol("x"), 10n, new Date(0), { a: undefined }, [undefined]])
      expect(() => canonicalJson(bad)).toThrow(DeclarationError);
  });
  it("refuses a cycle, and a key that is not ASCII", () => {
    const a = {};
    a.self = a;
    expect(() => canonicalJson(a)).toThrow(/itself/);
    expect(() => canonicalJson({ é: 1 })).toThrow(/ASCII/);
  });
  it("allows the same object twice (not a cycle)", () => {
    const x = { n: 1 };
    expect(canonicalJson([x, x])).toBe('[{"n":1},{"n":1}]');
  });
});

describe("buildDeclaration fails closed", () => {
  /** @param {() => unknown} f */
  const code = f => {
    try {
      f();
    } catch (e) {
      return /** @type {{ code?: string }} */ (e).code;
    }
    return null;
  };
  it("builds the document for a complete input, with the time in UTC, the assessor trimmed and the duration to 2 decimals", () => {
    const d = buildDeclaration(input());
    expect(d).toMatchObject({
      v: DECLARATION_VERSION,
      athlete: "17",
      test: "sprint_30m",
      attempt: 2,
      recorded_at: "2026-12-05T09:30:15.250Z",
      build: "0.2.0 · 2026-12-05",
    });
    expect(d.declared).toMatchObject({ assessor: "A. Coach", minor: true });
    expect(d.video).toEqual({ sha256: H("a"), bytes: 1234567, mime: "video/mp4", duration_s: 14.35 });
    expect(d.gps).toEqual({ sha256: H("b") });
    expect(d.result).toEqual({ value: 5.43, unit: "s", confidence: "AMBER" });
  });
  it("refuses without the athlete's (or guardian's) confirmation, and says which", () => {
    expect(code(() => buildDeclaration(input({ athleteConfirmed: false })))).toBe("DECL_NO_ATHLETE_CONFIRMATION");
    expect(() => buildDeclaration(input({ athleteConfirmed: false, minor: true }))).toThrow(/parent or guardian/);
    expect(() => buildDeclaration(input({ athleteConfirmed: false, minor: false }))).toThrow(/athlete has not/);
  });
  it("refuses without the assessor's confirmation or name", () => {
    expect(code(() => buildDeclaration(input({ coachConfirmed: false })))).toBe("DECL_NO_COACH_CONFIRMATION");
    expect(code(() => buildDeclaration(input({ assessor: "   " })))).toBe("DECL_NO_ASSESSOR");
  });
  it("refuses a confirmation that is only truthy (the string 'yes', 1)", () => {
    expect(code(() => buildDeclaration(input({ athleteConfirmed: "yes" })))).toBe("DECL_NO_ATHLETE_CONFIRMATION");
    expect(code(() => buildDeclaration(input({ coachConfirmed: 1 })))).toBe("DECL_NO_COACH_CONFIRMATION");
  });
  it("refuses a bad video hash (short, upper-case, not hex), an empty video, a missing type", () => {
    for (const sha256 of ["abc", H("A"), H("g"), "", undefined])
      expect(code(() => buildDeclaration(input({ video: { ...input().video, sha256 } })))).toBe("DECL_BAD_VIDEO_HASH");
    expect(code(() => buildDeclaration(input({ video: { ...input().video, bytes: 0 } })))).toBe("DECL_BAD_VIDEO_SIZE");
    expect(code(() => buildDeclaration(input({ video: { ...input().video, mime: "" } })))).toBe("DECL_BAD_VIDEO_TYPE");
    expect(code(() => buildDeclaration(input({ video: { ...input().video, durationSec: NaN } })))).toBe(
      "DECL_BAD_VIDEO_DURATION",
    );
  });
  it("needs exactly one of a location hash and a reason for no fix", () => {
    expect(buildDeclaration(input({ gps: { noFix: " permission denied " } })).gps).toEqual({
      no_fix: "permission denied",
    });
    expect(code(() => buildDeclaration(input({ gps: {} })))).toBe("DECL_BAD_GPS");
    expect(code(() => buildDeclaration(input({ gps: { noFix: "" } })))).toBe("DECL_BAD_GPS");
    expect(code(() => buildDeclaration(input({ gps: { sha256: H("b"), noFix: "x" } })))).toBe("DECL_BAD_GPS");
    expect(code(() => buildDeclaration(input({ gps: { sha256: "zz" } })))).toBe("DECL_BAD_GPS");
  });
  it("refuses an unknown test, a bad attempt number, a missing athlete, time or build", () => {
    expect(code(() => buildDeclaration(input({ testKey: "swimming" })))).toBe("DECL_BAD_TEST");
    for (const attemptNo of [0, 1.5, -1, NaN])
      expect(code(() => buildDeclaration(input({ attemptNo })))).toBe("DECL_BAD_ATTEMPT");
    expect(code(() => buildDeclaration(input({ athleteLocalId: "" })))).toBe("DECL_NO_ATHLETE");
    expect(code(() => buildDeclaration(input({ recordedAtMs: 0 })))).toBe("DECL_BAD_TIME");
    expect(code(() => buildDeclaration(input({ build: "" })))).toBe("DECL_NO_BUILD");
  });
  it("leaves the result out when there is none", () => {
    expect("result" in buildDeclaration(input({ result: undefined }))).toBe(false);
  });
});

describe("DER and raw signatures", () => {
  it("round-trips any 64 bytes, including leading zeros and high bits (property)", () => {
    fc.assert(
      fc.property(fc.uint8Array({ minLength: 64, maxLength: 64 }), raw => {
        const back = derToRaw(rawToDer(raw));
        return back.every((b, i) => b === raw[i]);
      }),
      { numRuns: 300 },
    );
  });
  it("handles r and s with leading zero bytes and with the top bit set", () => {
    const raw = new Uint8Array(64);
    raw[31] = 1;
    raw[32] = 0x80;
    raw[63] = 0xff; // r = 1, s = 0x80...ff
    expect(Array.from(derToRaw(rawToDer(raw)))).toEqual(Array.from(raw));
  });
  it("rejects malformed DER: empty, wrong tag, wrong length, trailing bytes, negative or oversized integers", () => {
    const good = rawToDer(Uint8Array.from({ length: 64 }, (_, i) => i + 1));
    const cases = [
      new Uint8Array(0),
      Uint8Array.from([0x31, ...good.subarray(1)]),
      good.subarray(0, good.length - 1),
      Uint8Array.from([...good, 0]),
      Uint8Array.from([0x30, 6, 2, 1, 0x80, 2, 1, 1]),
      Uint8Array.from([0x30, 3 + 37 + 3, 2, 37, ...new Array(37).fill(1), 2, 1, 1]),
    ];
    for (const c of cases) expect(() => derToRaw(c)).toThrow(DeclarationError);
  });
  it("rawToDer refuses anything but 64 bytes", () => {
    expect(() => rawToDer(new Uint8Array(63))).toThrow(DeclarationError);
  });
});

describe("signing and verifying (a software key stands in for the Keystore key)", () => {
  /** @type {CryptoKeyPair} */
  let key;
  /** @type {Uint8Array} */
  let pub;
  /** @type {Record<string, unknown>} */
  let decl;
  /** @type {Uint8Array} */
  let bytes;
  /** @type {Uint8Array} */
  let sigRaw;
  beforeAll(async () => {
    key = /** @type {CryptoKeyPair} */ (
      await subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])
    );
    pub = new Uint8Array(await subtle.exportKey("raw", key.publicKey));
    decl = buildDeclaration(input());
    bytes = declarationBytes(decl);
    sigRaw = await sign(key.privateKey, bytes);
  });
  it("accepts the signature, as raw bytes and as DER (what the Keystore gives)", async () => {
    expect(await verifySignature({ bytes, signature: sigRaw, publicKeyRaw: pub, subtle })).toEqual({
      ok: true,
      reason: null,
    });
    expect(await verifySignature({ bytes, signature: rawToDer(sigRaw), publicKeyRaw: pub, subtle })).toEqual({
      ok: true,
      reason: null,
    });
  });
  it("rejects a document with ANY change: every field altered after signing breaks it", async () => {
    /** @type {Array<(d: Record<string, any>) => void>} */
    const mutate = [
      d => {
        d.result.value = 5.0;
      },
      d => {
        d.video.sha256 = H("c");
      },
      d => {
        d.video.bytes += 1;
      },
      d => {
        d.athlete = "18";
      },
      d => {
        d.test = "shuttle_run";
      },
      d => {
        d.attempt = 1;
      },
      d => {
        d.recorded_at = "2026-12-05T09:30:16.250Z";
      },
      d => {
        d.declared.assessor = "B. Coach";
      },
      d => {
        d.gps = { no_fix: "x" };
      },
      d => {
        d.build = "other";
      },
      d => {
        d.extra = 1;
      },
    ];
    for (const m of mutate) {
      const d2 = JSON.parse(canonicalJson(decl));
      m(d2);
      expect(
        (await verifySignature({ bytes: declarationBytes(d2), signature: sigRaw, publicKeyRaw: pub, subtle })).ok,
      ).toBe(false);
    }
  });
  it("rejects a flipped bit anywhere in the signature, and a signature of another document", async () => {
    for (const at of [0, 31, 32, 63]) {
      const s = sigRaw.slice();
      s[at] ^= 1;
      expect((await verifySignature({ bytes, signature: s, publicKeyRaw: pub, subtle })).ok).toBe(false);
    }
    const other = declarationBytes(buildDeclaration(input({ attemptNo: 3 })));
    const otherSig = await sign(key.privateKey, other);
    expect((await verifySignature({ bytes, signature: otherSig, publicKeyRaw: pub, subtle })).ok).toBe(false);
  });
  it("rejects a signature by another key, a malformed signature, and a malformed key, with the reason", async () => {
    const k2 = /** @type {CryptoKeyPair} */ (
      await subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])
    );
    const s2 = await sign(k2.privateKey, bytes);
    expect(await verifySignature({ bytes, signature: s2, publicKeyRaw: pub, subtle })).toEqual({
      ok: false,
      reason: "bad_signature",
    });
    expect(await verifySignature({ bytes, signature: new Uint8Array(10), publicKeyRaw: pub, subtle })).toEqual({
      ok: false,
      reason: "bad_signature",
    });
    expect(await verifySignature({ bytes, signature: sigRaw, publicKeyRaw: new Uint8Array(65), subtle })).toEqual({
      ok: false,
      reason: "bad_key",
    });
    expect(await verifySignature({ bytes, signature: sigRaw, publicKeyRaw: pub.subarray(0, 64), subtle })).toEqual({
      ok: false,
      reason: "bad_key",
    });
  });
  it("the bytes that are signed are the canonical text: the same document always gives the same bytes", () => {
    expect(Array.from(declarationBytes(buildDeclaration(input())))).toEqual(Array.from(bytes));
  });
});

describe("checkBinding: the declaration against the files in hand", () => {
  const decl = buildDeclaration(input());
  const actual = { videoSha256: H("a"), videoBytes: 1234567, gpsSha256: H("b") };
  it("is ok when the video and the location file are the ones declared", () => {
    expect(checkBinding(decl, actual)).toEqual({ ok: true, problems: [] });
  });
  it("names a swapped or altered video, a changed size, and a swapped location file", () => {
    expect(checkBinding(decl, { ...actual, videoSha256: H("c") }).problems.join()).toMatch(
      /video does not match the hash/,
    );
    expect(checkBinding(decl, { ...actual, videoBytes: 1 }).problems.join()).toMatch(/size/);
    expect(checkBinding(decl, { ...actual, gpsSha256: H("d") }).problems.join()).toMatch(
      /location file does not match/,
    );
    expect(checkBinding(decl, { ...actual, gpsSha256: null }).ok).toBe(false);
  });
  it("with no fix declared, a location file that turns up anyway is a problem; none is fine", () => {
    const nf = buildDeclaration(input({ gps: { noFix: "permission denied" } }));
    expect(checkBinding(nf, { ...actual, gpsSha256: null }).ok).toBe(true);
    expect(checkBinding(nf, actual).problems.join()).toMatch(/no fix/);
  });
  it("rejects another version of the document, and a document with no gps field", () => {
    expect(checkBinding({ ...decl, v: 2 }, actual).problems.join()).toMatch(/version/);
    const rest = { ...decl };
    delete rest.gps;
    expect(checkBinding(rest, actual).ok).toBe(false);
  });
});
