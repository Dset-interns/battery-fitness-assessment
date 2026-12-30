// SHA-256 that can be fed in pieces: the standard vectors, Node's own SHA-256 as the oracle, and any way of cutting
// the input into pieces.
import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { createHash } from "node:crypto";
import { Sha256, sha256Hex, sha256Blob } from "@src/integrity/sha256.js";

/** @param {string} s */
const enc = s => new TextEncoder().encode(s);
/** @param {Uint8Array} bytes */
const node = bytes => createHash("sha256").update(bytes).digest("hex");

describe("standard test vectors (FIPS 180-4)", () => {
  it("empty input", () => {
    expect(sha256Hex(new Uint8Array(0))).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
  });
  it('"abc"', () => {
    expect(sha256Hex(enc("abc"))).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
  it("the 56-byte message that needs a second padding block", () => {
    expect(sha256Hex(enc("abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq"))).toBe(
      "248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1",
    );
  });
  it("the 112-byte message", () => {
    expect(
      sha256Hex(
        enc(
          "abcdefghbcdefghicdefghijdefghijkefghijklfghijklmghijklmnhijklmnoijklmnopjklmnopqklmnopqrlmnopqrsmnopqrstnopqrstu",
        ),
      ),
    ).toBe("cf5b16a778af8380036ce59e7b0492370b249b11e8f07a51afac45037afee9d1");
  });
  it("one million letters a", () => {
    expect(sha256Hex(new Uint8Array(1_000_000).fill(97))).toBe(
      "cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0",
    );
  });
});

describe("agreement with Node's SHA-256", () => {
  it("every length from 0 to 200 bytes (the padding edge cases at 55, 56, 63, 64, 119 and 120)", () => {
    for (let n = 0; n <= 200; n++) {
      const b = new Uint8Array(n).map((_, i) => (i * 31 + n) & 255);
      expect(sha256Hex(b), `length ${n}`).toBe(node(b));
    }
  });
  it("random inputs fed in random pieces give the same digest as one piece (property)", () => {
    fc.assert(
      fc.property(
        fc.uint8Array({ maxLength: 2000 }),
        fc.array(fc.integer({ min: 1, max: 300 }), { maxLength: 30 }),
        (data, cuts) => {
          const h = new Sha256();
          let at = 0;
          for (const c of cuts) {
            h.update(data.subarray(at, at + c));
            at += c;
          }
          h.update(data.subarray(at));
          return h.digestHex() === node(data);
        },
      ),
      { numRuns: 200 },
    );
  });
});

describe("use", () => {
  it("digestHex can be read again and gives the same answer", () => {
    const h = new Sha256().update(enc("abc"));
    expect(h.digestHex()).toBe(h.digestHex());
  });
  it("refuses more input after the digest: a finished hash is not extended silently", () => {
    const h = new Sha256();
    h.digestHex();
    expect(() => h.update(enc("x"))).toThrow(/after digest/);
  });
  it("update returns the hasher, so calls chain", () => {
    const h = new Sha256();
    expect(h.update(enc("a"))).toBe(h);
  });
});

describe("sha256Blob", () => {
  /** @param {Uint8Array<ArrayBuffer>} bytes */
  const blobOf = bytes => new Blob([bytes]);
  it("hashes a blob in pieces to the same digest as hashing it whole", async () => {
    const bytes = new Uint8Array(100_003).map((_, i) => (i * 7) & 255);
    expect(await sha256Blob(blobOf(bytes), 4096)).toBe(node(bytes));
    expect(await sha256Blob(blobOf(bytes), 1_000_000)).toBe(node(bytes));
  });
  it("reads one piece at a time: no slice is larger than the chunk size", async () => {
    const sizes = /** @type {number[]} */ ([]),
      fake = {
        size: 10_000,
        slice: (/** @type {number} */ a, /** @type {number} */ b) => {
          sizes.push(b - a);
          return { arrayBuffer: async () => new ArrayBuffer(b - a) };
        },
      };
    await sha256Blob(fake, 3000);
    expect(sizes).toEqual([3000, 3000, 3000, 1000]);
  });
  it("hashes an empty blob", async () => {
    expect(await sha256Blob(blobOf(new Uint8Array(0)))).toBe(node(new Uint8Array(0)));
  });
});
