#!/usr/bin/env node
// Makes a test vector for the server's signature check: a declaration written by the phone's own code
// (src/integrity/declaration.js), signed with a
// throw-away P-256 key, the signature given in DER as the Android Keystore gives it. The backend test verifies it,
// which proves the two
// languages agree on the bytes and the signature form. The key is made here and discarded; only the PUBLIC key is
// written.
//
//   node tools/integrity/make_vector.mjs > backend/tests/fixtures/declaration_vector.json
import { webcrypto } from "node:crypto";
import { buildDeclaration, declarationBytes } from "../../web/src/integrity/declaration.js";
import { rawToDer } from "../../web/src/integrity/signatureFormat.js";

const subtle = webcrypto.subtle;
const key = /** @type {CryptoKeyPair} */ (
  await subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"])
);
const decl = buildDeclaration({
  athleteLocalId: "17",
  testKey: "sprint_30m",
  attemptNo: 2,
  recordedAtMs: Date.UTC(2026, 11, 5, 9, 30, 15, 250),
  athleteConfirmed: true,
  coachConfirmed: true,
  minor: true,
  assessor: "A. Coach",
  video: { sha256: "a".repeat(64), bytes: 1234567, mime: "video/mp4", durationSec: 14.3456 },
  gps: { sha256: "b".repeat(64) },
  build: "0.2.0 · 2026-12-05",
  result: { value: 5.43, unit: "s", confidence: "AMBER" },
});
const bytes = declarationBytes(decl);
const sig = new Uint8Array(await subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key.privateKey, Buffer.from(bytes)));
const b64 = (/** @type {Uint8Array} */ u) => Buffer.from(u).toString("base64");
process.stdout.write(
  JSON.stringify(
    {
      note: "Made by tools/integrity/make_vector.mjs with a throw-away key. canonical_b64 is the exact bytes that were signed.",
      canonical_b64: b64(bytes),
      signature_der_b64: b64(rawToDer(sig)),
      public_key_raw_b64: b64(new Uint8Array(await subtle.exportKey("raw", key.publicKey))),
    },
    null,
    2,
  ) + "\n",
);
