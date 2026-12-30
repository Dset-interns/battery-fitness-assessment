// The shipped model files are the pinned ones, and a changed one is not loaded (src/vision/modelManifest.js).
import { describe, it, expect, afterEach } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { verifySums, manifestSource, parseSums } from "../../tools/generate/make_manifest.mjs";
import { fetchVerified, sha256Hex, ModelError } from "@src/vision/modelVerify.js";
import { MODEL_MANIFEST } from "@src/vision/modelManifest.js";
import { bindLang } from "@src/shared/i18n.js";

const WEB = path.resolve(import.meta.dirname, "../../web");
// The fakes below carry only the fields fetchVerified reads (ok, status, arrayBuffer), not a whole Response.
/** @param {() => Promise<unknown>} fn @returns {typeof fetch} */
const asFetch = fn => /** @type {typeof fetch} */ (/** @type {unknown} */ (fn));
/** @param {Uint8Array} bytes @param {number} [status] */
const fakeFetch = (bytes, status = 200) =>
  asFetch(async () => ({
    ok: status >= 200 && status < 300,
    status,
    arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  }));
afterEach(() => bindLang(() => "en"));

describe("the shipped model and runtime files match their pinned SHA-256", () => {
  it("models/SHA256SUMS", () => {
    expect(verifySums(path.join(WEB, "models"))).toEqual([]);
  });
  it("vendor/mediapipe/SHA256SUMS", () => {
    expect(verifySums(path.join(WEB, "vendor/mediapipe"))).toEqual([]);
  });
  it("the page's manifest is the one generated from models/SHA256SUMS (run npm run models:manifest if this fails)", () => {
    expect(fs.readFileSync(path.join(WEB, "src/vision/modelManifest.js"), "utf8")).toBe(
      manifestSource(path.join(WEB, "models")),
    );
  });
  it("every file in models/ and vendor/mediapipe/ is listed in a SHA256SUMS, so nothing unpinned can ship", () => {
    /** @param {string} d */
    const listed = d => new Set(parseSums(fs.readFileSync(path.join(WEB, d, "SHA256SUMS"), "utf8")).map(x => x.file));
    /** @param {string} d @param {RegExp} ext */
    const files = (d, ext) =>
      fs
        .readdirSync(path.join(WEB, d), { recursive: true })
        .filter(f => ext.test(String(f)))
        .map(f => String(f).split(path.sep).join("/")); // "/" as in SHA256SUMS, on Windows too
    for (const f of files("models", /\.task$/)) expect(listed("models").has(f), f).toBe(true);
    for (const f of files("vendor/mediapipe", /\.(mjs|js|wasm|task)$/))
      expect(listed("vendor/mediapipe").has(f), f).toBe(true);
  });
  it("the real model files pass the same check the app makes", async () => {
    for (const m of Object.values(MODEL_MANIFEST)) {
      const bytes = await fetchVerified("x", m, {
        fetchFn: asFetch(async () => {
          const b = fs.readFileSync(path.join(WEB, m.file));
          return {
            ok: true,
            status: 200,
            arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength),
          };
        }),
      });
      expect(bytes.length).toBe(m.bytes);
    }
  });
});

describe("loading a model fails closed", () => {
  const good = new Uint8Array([1, 2, 3, 4, 5]);
  it("returns the bytes when the hash matches", async () => {
    const sha256 = await sha256Hex(good);
    expect(await fetchVerified("u", { sha256, bytes: 5 }, { fetchFn: fakeFetch(good) })).toEqual(good);
  });
  it("a changed byte is MODEL_CORRUPT, with the expected and actual hash in the detail", async () => {
    const sha256 = await sha256Hex(good),
      bad = new Uint8Array([1, 2, 3, 4, 6]);
    const err = await fetchVerified("u", { sha256, bytes: 5 }, { fetchFn: fakeFetch(bad) }).catch(e => e);
    expect(err).toBeInstanceOf(ModelError);
    expect(err.code).toBe("MODEL_CORRUPT");
    expect(err.detail).toContain(sha256);
  });
  it("a different size is MODEL_CORRUPT before any hashing", async () => {
    const err = await fetchVerified("u", { sha256: "0".repeat(64), bytes: 9 }, { fetchFn: fakeFetch(good) }).catch(
      e => e,
    );
    expect(err.code).toBe("MODEL_CORRUPT");
    expect(err.detail).toMatch(/expected 9 bytes, got 5/);
  });
  it("a missing file (HTTP 404) is MODEL_MISSING", async () => {
    const err = await fetchVerified("u", { sha256: "0".repeat(64) }, { fetchFn: fakeFetch(good, 404) }).catch(e => e);
    expect(err.code).toBe("MODEL_MISSING");
    expect(err.detail).toMatch(/HTTP 404/);
  });
  it("a network error is MODEL_MISSING, and nothing else is tried", async () => {
    let calls = 0;
    const err = await fetchVerified(
      "u",
      { sha256: "0".repeat(64) },
      {
        fetchFn: asFetch(async () => {
          calls++;
          throw new TypeError("Failed to fetch");
        }),
      },
    ).catch(e => e);
    expect(err.code).toBe("MODEL_MISSING");
    expect(calls).toBe(1);
  });
  it("the message is shown in English and in Hindi", async () => {
    const e1 = await fetchVerified("u", { sha256: "0".repeat(64) }, { fetchFn: fakeFetch(good, 500) }).catch(e => e);
    expect(e1.message).toBe("The pose-AI file could not be read. Reinstall the app.");
    bindLang(() => "hi");
    const e2 = await fetchVerified("u", { sha256: "0".repeat(64) }, { fetchFn: fakeFetch(good, 500) }).catch(e => e);
    expect(e2.message).toMatch(/[ऀ-ॿ]/);
  });
});
