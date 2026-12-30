// Sealed storage: round trip, and every kind of tampering failing closed. Node's Web Crypto stands in for the phone's.
import { describe, it, expect, beforeAll } from "vitest";
import fc from "fast-check";
import { webcrypto } from "node:crypto";
import { seal, open, pack, unpack, SealError, NONCE_BYTES } from "../../../planned/seal.js";

// Node's webcrypto types differ from the DOM's that the src is written against; the objects behave the same, so cast
// once, here.
const subtle = /** @type {SubtleCrypto} */ (/** @type {unknown} */ (webcrypto.subtle));
const random = /** @type {(a: Uint8Array) => Uint8Array} */ (
  a => {
    webcrypto.getRandomValues(/** @type {Uint8Array<ArrayBuffer>} */ (a));
    return a;
  }
);
/** @type {CryptoKey} */
let key;
/** @type {CryptoKey} */
let other;
const newKey = async () =>
  /** @type {CryptoKey} */ (await subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]));
beforeAll(async () => {
  key = await newKey();
  other = await newKey();
});
/** @param {string} s */
const enc = s => new TextEncoder().encode(s);
/** @param {Promise<unknown>} p */
const code = async p => {
  try {
    await p;
  } catch (e) {
    return /** @type {{ code?: string }} */ (e).code;
  }
  return null;
};

describe("seal and open", () => {
  it("opens what it sealed (property, any bytes)", async () => {
    await fc.assert(
      fc.asyncProperty(fc.uint8Array({ maxLength: 3000 }), async plain => {
        const s = await seal({ subtle, random, key, plain, recordKey: "v:1:height:1" });
        const back = await open({ subtle, key, ...s, recordKey: "v:1:height:1" });
        return back.length === plain.length && back.every((b, i) => b === plain[i]);
      }),
      { numRuns: 40 },
    );
  });
  it("uses a fresh nonce each time, so the same file seals to different bytes", async () => {
    const a = await seal({ subtle, random, key, plain: enc("same"), recordKey: "k" }),
      b = await seal({ subtle, random, key, plain: enc("same"), recordKey: "k" });
    expect(a.nonce.length).toBe(NONCE_BYTES);
    expect(Array.from(a.nonce)).not.toEqual(Array.from(b.nonce));
    expect(Array.from(a.data)).not.toEqual(Array.from(b.data));
  });
  it("the sealed data is longer than the plain data by the tag only, and does not contain the plain text", async () => {
    const s = await seal({ subtle, random, key, plain: enc("secret athlete video"), recordKey: "k" });
    expect(s.data.length).toBe(20 + 16);
    expect(new TextDecoder().decode(s.data)).not.toContain("secret");
  });
  it("refuses to seal without the record's key", async () => {
    expect(await code(seal({ subtle, random, key, plain: enc("x"), recordKey: "" }))).toBe("SEAL_NO_RECORD_KEY");
  });
});

describe("opening fails closed", () => {
  /** @type {{ nonce: Uint8Array, data: Uint8Array }} */
  let s;
  beforeAll(async () => {
    s = await seal({ subtle, random, key, plain: enc("the clip"), recordKey: "v:7:sit_ups:1" });
  });
  it("with another record's key: a stored file cannot be moved to another record", async () => {
    expect(await code(open({ subtle, key, ...s, recordKey: "v:8:sit_ups:1" }))).toBe("SEAL_OPEN_FAILED");
  });
  it("with another key", async () => {
    expect(await code(open({ subtle, key: other, ...s, recordKey: "v:7:sit_ups:1" }))).toBe("SEAL_OPEN_FAILED");
  });
  it("after a single flipped bit in the data, in the tag, or in the nonce", async () => {
    for (const at of [0, 3, s.data.length - 1]) {
      const d = s.data.slice();
      d[at] ^= 1;
      expect(await code(open({ subtle, key, nonce: s.nonce, data: d, recordKey: "v:7:sit_ups:1" })), `data ${at}`).toBe(
        "SEAL_OPEN_FAILED",
      );
    }
    const n = s.nonce.slice();
    n[0] ^= 1;
    expect(await code(open({ subtle, key, nonce: n, data: s.data, recordKey: "v:7:sit_ups:1" }))).toBe(
      "SEAL_OPEN_FAILED",
    );
  });
  it("after truncation or extension of the data", async () => {
    expect(
      await code(
        open({ subtle, key, nonce: s.nonce, data: s.data.subarray(0, s.data.length - 1), recordKey: "v:7:sit_ups:1" }),
      ),
    ).toBe("SEAL_OPEN_FAILED");
    expect(
      await code(
        open({ subtle, key, nonce: s.nonce, data: Uint8Array.from([...s.data, 0]), recordKey: "v:7:sit_ups:1" }),
      ),
    ).toBe("SEAL_OPEN_FAILED");
  });
  it("with a nonce of the wrong length, says so", async () => {
    expect(await code(open({ subtle, key, nonce: new Uint8Array(8), data: s.data, recordKey: "v:7:sit_ups:1" }))).toBe(
      "SEAL_BAD_NONCE",
    );
  });
  it("returns nothing, only an error, when it fails", async () => {
    await expect(open({ subtle, key: other, ...s, recordKey: "v:7:sit_ups:1" })).rejects.toBeInstanceOf(SealError);
  });
});

describe("pack and unpack", () => {
  it("round-trips, and the packed file opens", async () => {
    const s = await seal({ subtle, random, key, plain: enc("hello"), recordKey: "r" });
    const u = unpack(pack(s));
    expect(Array.from(u.nonce)).toEqual(Array.from(s.nonce));
    expect(Array.from(u.data)).toEqual(Array.from(s.data));
    expect(new TextDecoder().decode(await open({ subtle, key, ...u, recordKey: "r" }))).toBe("hello");
  });
  it("refuses bytes too short to hold a nonce and a tag", () => {
    expect(() => unpack(new Uint8Array(27))).toThrow(SealError);
    expect(() => unpack(new Uint8Array(28))).not.toThrow();
  });
});
