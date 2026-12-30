// Signing a declaration through the native bridge (docs/development/BRIDGE_SIGNING.md). The page never holds the
// signing key:
// the Android Keystore does. This module builds the document, asks the bridge to sign its canonical bytes, and
// then CHECKS the answer (a signature that does not verify is refused) before the page stores it. Fails closed:
// with no bridge, a failing bridge, or an answer that does not check out, the result says "unsigned" with the
// reason; nothing is ever reported as signed that is not.
//
// Pure apart from the bridge and the Web Crypto object the caller passes in, so tests use a software key in place
// of the Keystore.
import { DeclarationError, buildDeclaration, declarationBytes, verifySignature } from "./declaration.js";
import { derToRaw } from "./signatureFormat.js";

/** The methods the native side offers (see docs/development/BRIDGE_SIGNING.md). All answer with a JSON string.
 * @typedef {object} SigningBridge
 * @property {() => string} ensureSigningKey
 * @property {(canonicalBase64: string) => string} signDeclaration
 * @property {() => string} [signingKeyStatus] */

/**
 * Why a declaration is unsigned. Stable codes.
 * @typedef
 * {"NO_BRIDGE"|"DECLARATION_REFUSED"|"KEY_UNAVAILABLE"|"KEY_INVALIDATED"|"KEY_MISSING"|"SIGN_FAILED"|"BAD_BRIDGE_ANSWER"|"SIGN_VERIFY_FAILED"}
 *   UnsignedReason
 */

/**
 * @typedef {{signed: true, canonical: string, signatureDer: string, publicKeyRaw: string, declaration:
 *   Record<string, unknown>} | {signed: false, reason: UnsignedReason, detail: string}} SignResult
 */

const b64 = (/** @type {Uint8Array} */ u) => {
  let s = "";
  for (let i = 0; i < u.length; i += 0x8000)
    s += String.fromCharCode.apply(null, /** @type {any} */ (u.subarray(i, i + 0x8000)));
  return btoa(s);
};

const unb64 = (/** @type {string} */ s) => {
  const bin = atob(s);
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u;
};

/** @param {() => string} call @returns {any} the parsed answer, or null when the bridge threw or did not answer JSON */
function ask(call) {
  try {
    const x = JSON.parse(call());
    return x && typeof x === "object" ? x : null;
  } catch {
    return null;
  }
}

/**
 * Build, sign and check a declaration.
 * @param {{bridge: SigningBridge|null|undefined, subtle: SubtleCrypto, input:
 *   import("./declaration.js").DeclarationInput}} a
 * @returns {Promise<SignResult>}
 */
export async function signDeclaration({ bridge, subtle, input }) {
  let decl;
  try {
    decl = buildDeclaration(input);
  } catch (e) {
    return {
      signed: false,
      reason: "DECLARATION_REFUSED",
      detail: e instanceof DeclarationError ? `${e.code}: ${e.message}` : String(e),
    };
  }
  if (!bridge || typeof bridge.signDeclaration !== "function" || typeof bridge.ensureSigningKey !== "function")
    return { signed: false, reason: "NO_BRIDGE", detail: "this build has no Android Keystore bridge" };
  const bytes = declarationBytes(decl);

  const key = ask(() => bridge.ensureSigningKey());
  if (!key) return { signed: false, reason: "BAD_BRIDGE_ANSWER", detail: "ensureSigningKey gave no usable answer" };
  if (!key.ok) return { signed: false, reason: "KEY_UNAVAILABLE", detail: `${key.code || "?"}: ${key.message || ""}` };

  const ans = ask(() => bridge.signDeclaration(b64(bytes)));
  if (!ans) return { signed: false, reason: "BAD_BRIDGE_ANSWER", detail: "signDeclaration gave no usable answer" };
  if (!ans.ok) {
    const code = String(ans.code || "");
    const reason =
      code === "KEY_INVALIDATED" ? "KEY_INVALIDATED" : code === "KEY_MISSING" ? "KEY_MISSING" : "SIGN_FAILED";
    return { signed: false, reason, detail: `${code || "?"}: ${ans.message || ""}` };
  }
  let sig;
  let pub;
  try {
    sig = unb64(String(ans.signatureDer));
    pub = unb64(String(ans.publicKeyRaw));
  } catch {
    return { signed: false, reason: "BAD_BRIDGE_ANSWER", detail: "the answer was not base64" };
  }
  if (pub.length !== 65 || pub[0] !== 0x04)
    return {
      signed: false,
      reason: "BAD_BRIDGE_ANSWER",
      detail: "the public key is not a 65-byte uncompressed P-256 point",
    };
  try {
    derToRaw(sig);
  } catch {
    return { signed: false, reason: "BAD_BRIDGE_ANSWER", detail: "the signature is not well-formed DER" };
  }
  const v = await verifySignature({ bytes, signature: sig, publicKeyRaw: pub, subtle });
  if (!v.ok)
    return { signed: false, reason: "SIGN_VERIFY_FAILED", detail: `the signature does not verify (${v.reason})` };
  return {
    signed: true,
    canonical: new TextDecoder().decode(bytes),
    signatureDer: b64(sig),
    publicKeyRaw: b64(pub),
    declaration: decl,
  };
}
