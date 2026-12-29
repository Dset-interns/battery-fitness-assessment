// A signature in the two forms it comes in: DER from Android, raw for the check.
import { DeclarationError } from "./declaration.js";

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
