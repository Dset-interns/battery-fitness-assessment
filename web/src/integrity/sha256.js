// SHA-256 (FIPS 180-4) that can be fed in pieces. The Web Crypto digest needs the whole input in memory at once,
// which a 200 MB endurance video on a 3 GB phone cannot afford; this hashes a video chunk by chunk. Checked
// against the standard test vectors and against Node's own SHA-256 on random inputs
// (tests/data/integrity/sha256.test.js). Pure: no DOM, no clock.

const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98,
  0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786,
  0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8,
  0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819,
  0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a,
  0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7,
  0xc67178f2,
]);

const rotr = (/** @type {number} */ x, /** @type {number} */ n) => (x >>> n) | (x << (32 - n));

export class Sha256 {
  constructor() {
    this.h = new Uint32Array([
      0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
    ]);
    this.buf = new Uint8Array(64);
    this.fill = 0; // bytes waiting in buf
    this.total = 0; // bytes fed so far
    this.w = new Uint32Array(64);
    this.done = false;
  }

  /** @param {Uint8Array} block 64 bytes at offset `at` @param {number} at */
  #compress(block, at) {
    const w = this.w;
    const h = this.h;
    for (let i = 0; i < 16; i++) {
      const j = at + i * 4;
      w[i] = ((block[j] << 24) | (block[j + 1] << 16) | (block[j + 2] << 8) | block[j + 3]) >>> 0;
    }
    for (let i = 16; i < 64; i++) {
      const a = w[i - 15];
      const b = w[i - 2];
      const s0 = rotr(a, 7) ^ rotr(a, 18) ^ (a >>> 3);
      const s1 = rotr(b, 17) ^ rotr(b, 19) ^ (b >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let a = h[0];
    let b = h[1];
    let c = h[2];
    let d = h[3];
    let e = h[4];
    let f = h[5];
    let g = h[6];
    let hh = h[7];
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (hh + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      hh = g;
      g = f;
      f = e;
      e = (d + t1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) >>> 0;
    }
    h[0] = (h[0] + a) >>> 0;
    h[1] = (h[1] + b) >>> 0;
    h[2] = (h[2] + c) >>> 0;
    h[3] = (h[3] + d) >>> 0;
    h[4] = (h[4] + e) >>> 0;
    h[5] = (h[5] + f) >>> 0;
    h[6] = (h[6] + g) >>> 0;
    h[7] = (h[7] + hh) >>> 0;
  }

  /**
   * Feed bytes. Throws after `digest()`: a finished hash must not be extended silently.
   * @param {Uint8Array} data
   * @returns {this}
   */
  update(data) {
    if (this.done) throw new Error("Sha256: update after digest");
    let i = 0;
    this.total += data.length;
    if (this.fill) {
      const take = Math.min(64 - this.fill, data.length);
      this.buf.set(data.subarray(0, take), this.fill);
      this.fill += take;
      i = take;
      if (this.fill === 64) {
        this.#compress(this.buf, 0);
        this.fill = 0;
      }
    }
    for (; i + 64 <= data.length; i += 64) this.#compress(data, i);
    if (i < data.length) {
      this.buf.set(data.subarray(i), 0);
      this.fill = data.length - i;
    }
    return this;
  }

  /** @returns {string} the digest as 64 lowercase hex characters */
  digestHex() {
    if (!this.done) {
      const bits = this.total * 8;
      const pad = new Uint8Array((this.fill < 56 ? 56 : 120) - this.fill + 8);
      pad[0] = 0x80;
      const hi = Math.floor(bits / 0x100000000);
      const lo = bits >>> 0;
      const n = pad.length;
      pad[n - 8] = hi >>> 24;
      pad[n - 7] = hi >>> 16;
      pad[n - 6] = hi >>> 8;
      pad[n - 5] = hi;
      pad[n - 4] = lo >>> 24;
      pad[n - 3] = lo >>> 16;
      pad[n - 2] = lo >>> 8;
      pad[n - 1] = lo;
      const saved = this.total;
      this.update(pad);
      this.total = saved;
      this.done = true;
    }
    return [...this.h].map(x => x.toString(16).padStart(8, "0")).join("");
  }
}

/** @param {Uint8Array} data @returns {string} */
export const sha256Hex = data => new Sha256().update(data).digestHex();

/**
 * The SHA-256 of a Blob, read in pieces so that only one piece is in memory at a time.
 * @param {{size: number, slice: (a: number, b: number) => {arrayBuffer: () => Promise<ArrayBuffer>}}} blob
 * @param {number} [chunkBytes]
 * @returns {Promise<string>}
 */
export async function sha256Blob(blob, chunkBytes = 4 * 1024 * 1024) {
  const h = new Sha256();
  for (let at = 0; at < blob.size; at += chunkBytes)
    h.update(new Uint8Array(await blob.slice(at, Math.min(blob.size, at + chunkBytes)).arrayBuffer()));
  return h.digestHex();
}
