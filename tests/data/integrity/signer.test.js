// Signing through the native bridge, with a software key standing in for the Android Keystore: the answer is checked,
// and every failure is "unsigned".
import { describe, it, expect } from "vitest";
import { generateKeyPairSync, sign as nodeSign, webcrypto } from "node:crypto";
import { signDeclaration } from "@src/integrity/signer.js";
import { buildDeclaration, declarationBytes, verifySignature } from "@src/integrity/declaration.js";

const subtle = /** @type {SubtleCrypto} */ (/** @type {unknown} */ (webcrypto.subtle));
const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
const jwk = publicKey.export({ format: "jwk" });
const PUB = Buffer.concat([
  Buffer.from([4]),
  Buffer.from(String(jwk.x), "base64url"),
  Buffer.from(String(jwk.y), "base64url"),
]);
const b64 = (/** @type {Uint8Array} */ u) => Buffer.from(u).toString("base64");

/**
 * A bridge that behaves like the Keystore: DER signatures over the given bytes, answers as JSON strings.
 * @param {Record<string, any>} [over]
 */
const bridge = (over = {}) => ({
  ensureSigningKey: () =>
    JSON.stringify({
      ok: true,
      alias: "bfa_declaration_v1",
      publicKeyRaw: b64(PUB),
      hardwareBacked: true,
      strongBox: false,
      created: false,
    }),
  signDeclaration: (/** @type {string} */ canonical) =>
    JSON.stringify({
      ok: true,
      signatureDer: b64(nodeSign("sha256", Buffer.from(canonical, "base64"), { key: privateKey, dsaEncoding: "der" })),
      publicKeyRaw: b64(PUB),
    }),
  ...over,
});
const INPUT = {
  athleteLocalId: "9",
  testKey: "sit_ups",
  attemptNo: 1,
  recordedAtMs: Date.UTC(2026, 11, 5, 9, 0, 0),
  athleteConfirmed: true,
  coachConfirmed: true,
  minor: false,
  assessor: "A. Coach",
  video: { sha256: "c".repeat(64), bytes: 5000, mime: "video/mp4", durationSec: 45 },
  gps: { noFix: "consent_not_given" },
  build: "0.2.0",
  result: { value: 22, unit: "reps", confidence: "GREEN" },
};
const run = (/** @type {any} */ b, /** @type {any} */ input = INPUT) => signDeclaration({ bridge: b, subtle, input });

describe("a good bridge", () => {
  it("gives a signed declaration whose signature verifies against the canonical text it carries, and the public key", async () => {
    const r = await run(bridge());
    expect(r.signed).toBe(true);
    if (!r.signed) return;
    const ok = await verifySignature({
      bytes: new TextEncoder().encode(r.canonical),
      signature: new Uint8Array(Buffer.from(r.signatureDer, "base64")),
      publicKeyRaw: new Uint8Array(Buffer.from(r.publicKeyRaw, "base64")),
      subtle,
    });
    expect(ok.ok).toBe(true);
    expect(r.canonical).toBe(new TextDecoder().decode(declarationBytes(buildDeclaration(INPUT))));
    expect(r.declaration).toMatchObject({ test: "sit_ups", attempt: 1 });
  });
  it("sends the exact canonical bytes to the bridge, as base64", async () => {
    let got = "";
    await run(
      bridge({
        signDeclaration: (/** @type {string} */ c) => {
          got = c;
          return bridge().signDeclaration(c);
        },
      }),
    );
    expect(Buffer.from(got, "base64").toString("utf8")).toBe(
      new TextDecoder().decode(declarationBytes(buildDeclaration(INPUT))),
    );
  });
});

describe("fails closed: unsigned, with the reason", () => {
  it("without a bridge (a plain browser, the iPhone build) or with a bridge missing the methods", async () => {
    for (const b of [null, undefined, {}, { ensureSigningKey: () => "{}" }])
      expect(await run(b)).toMatchObject({ signed: false, reason: "NO_BRIDGE" });
  });
  it("when the declaration cannot be built (no confirmation, a bad hash): the bridge is not even called", async () => {
    let called = 0;
    const b = bridge({
      signDeclaration: () => {
        called++;
        return "{}";
      },
      ensureSigningKey: () => {
        called++;
        return "{}";
      },
    });
    expect(await run(b, { ...INPUT, coachConfirmed: false })).toMatchObject({
      signed: false,
      reason: "DECLARATION_REFUSED",
    });
    expect(await run(b, { ...INPUT, video: { ...INPUT.video, sha256: "x" } })).toMatchObject({
      signed: false,
      reason: "DECLARATION_REFUSED",
    });
    expect(called).toBe(0);
  });
  it("when the key cannot be made", async () => {
    expect(
      await run(
        bridge({ ensureSigningKey: () => JSON.stringify({ ok: false, code: "KEYSTORE_UNAVAILABLE", message: "no" }) }),
      ),
    ).toMatchObject({ signed: false, reason: "KEY_UNAVAILABLE" });
  });
  it("when the bridge says the key was invalidated or is missing or signing failed, with the code in the detail", async () => {
    for (const [code, reason] of [
      ["KEY_INVALIDATED", "KEY_INVALIDATED"],
      ["KEY_MISSING", "KEY_MISSING"],
      ["SIGN_FAILED", "SIGN_FAILED"],
      ["BAD_INPUT", "SIGN_FAILED"],
      ["SOMETHING_NEW", "SIGN_FAILED"],
    ]) {
      const r = await run(bridge({ signDeclaration: () => JSON.stringify({ ok: false, code, message: "m" }) }));
      expect(r).toMatchObject({ signed: false, reason });
      expect(!r.signed && r.detail).toContain(code);
    }
  });
  it("when the bridge throws, or answers something that is not JSON, or JSON that is not an object", async () => {
    for (const bad of [
      () => {
        throw new Error("boom");
      },
      () => "not json",
      () => "null",
      () => "42",
      () => "",
    ]) {
      expect(await run(bridge({ signDeclaration: bad }))).toMatchObject({ signed: false, reason: "BAD_BRIDGE_ANSWER" });
      expect(await run(bridge({ ensureSigningKey: bad }))).toMatchObject({
        signed: false,
        reason: "BAD_BRIDGE_ANSWER",
      });
    }
  });
  it("when the answer is not base64, the key is not a 65-byte P-256 point, or the signature is not DER", async () => {
    const good = JSON.parse(bridge().signDeclaration(Buffer.from("x").toString("base64")));
    for (const ans of [
      { ...good, signatureDer: "***" },
      { ...good, publicKeyRaw: b64(PUB.subarray(0, 64)) },
      { ...good, publicKeyRaw: b64(Buffer.concat([Buffer.from([2]), PUB.subarray(1)])) },
      { ...good, signatureDer: b64(new Uint8Array(10)) },
      { ok: true },
    ])
      expect(await run(bridge({ signDeclaration: () => JSON.stringify(ans) }))).toMatchObject({
        signed: false,
        reason: "BAD_BRIDGE_ANSWER",
      });
  });
});

describe("the answer is checked, not trusted", () => {
  it("a signature that does not verify is refused: SIGN_VERIFY_FAILED", async () => {
    const other = generateKeyPairSync("ec", { namedCurve: "P-256" });
    const b = bridge({
      signDeclaration: (/** @type {string} */ c) =>
        JSON.stringify({
          ok: true,
          signatureDer: b64(
            nodeSign("sha256", Buffer.from(c, "base64"), { key: other.privateKey, dsaEncoding: "der" }),
          ),
          publicKeyRaw: b64(PUB),
        }),
    });
    expect(await run(b)).toMatchObject({ signed: false, reason: "SIGN_VERIFY_FAILED" });
  });
  it("a signature over different bytes (the bridge altered the document) is refused", async () => {
    const b = bridge({
      signDeclaration: (/** @type {string} */ c) =>
        bridge().signDeclaration(Buffer.from(Buffer.from(c, "base64").toString() + " ").toString("base64")),
    });
    expect(await run(b)).toMatchObject({ signed: false, reason: "SIGN_VERIFY_FAILED" });
  });
  it("a valid signature by a key other than the one answered with is refused", async () => {
    const other = generateKeyPairSync("ec", { namedCurve: "P-256" }),
      oj = other.publicKey.export({ format: "jwk" });
    const otherPub = Buffer.concat([
      Buffer.from([4]),
      Buffer.from(String(oj.x), "base64url"),
      Buffer.from(String(oj.y), "base64url"),
    ]);
    const b = bridge({
      signDeclaration: (/** @type {string} */ c) =>
        JSON.stringify({
          ok: true,
          signatureDer: JSON.parse(bridge().signDeclaration(c)).signatureDer,
          publicKeyRaw: b64(otherPub),
        }),
    });
    expect(await run(b)).toMatchObject({ signed: false, reason: "SIGN_VERIFY_FAILED" });
  });
});
