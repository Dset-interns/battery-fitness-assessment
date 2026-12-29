// Loads a model file from the app's own files and checks it against its pinned SHA-256 before it is used.
//
// Implements: Concept Note 7.1 and 7.3 (nothing is fetched from the network; the app is fully offline) and the
// integrity of the pose-AI files (FSR 3.4 and 5, DEPENDENCIES). It fails closed: a missing or altered file stops
// the pose tests with a message in both languages; there is no fallback to a remote copy.
import { t } from "../shared/i18n.js";

/**
 * Why a model could not be used. `code` is stable; `message` is in the current language and is shown to the
 * assessor.
 */
export class ModelError extends Error {
  /**
   * @param {"MODEL_MISSING"|"MODEL_CORRUPT"} code
   * @param {string} message
   * @param {string} [detail] technical detail for the log, never shown
   */
  constructor(code, message, detail) {
    super(message);
    this.name = "ModelError";
    this.code = code;
    this.detail = detail;
  }
}

/**
 * @param {ArrayBuffer|Uint8Array} bytes
 * @param {SubtleCrypto} [subtle]
 * @returns {Promise<string>} lowercase hexadecimal SHA-256
 */
export async function sha256Hex(bytes, subtle = globalThis.crypto.subtle) {
  // the types allow a SharedArrayBuffer-backed view; the bytes here come from fetch or a test
  const digest = new Uint8Array(await subtle.digest("SHA-256", /** @type {BufferSource} */ (bytes)));
  return Array.from(digest, b => b.toString(16).padStart(2, "0")).join("");
}

const missing = () =>
  t("The pose-AI file could not be read. Reinstall the app.", "पोज़ AI फ़ाइल नहीं पढ़ी जा सकी। ऐप दोबारा इंस्टॉल करें।");

const corrupt = () => t("The pose-AI file is damaged. Reinstall the app.", "पोज़ AI फ़ाइल खराब है। ऐप दोबारा इंस्टॉल करें।");

/**
 * Reads `url` and returns its bytes only if they match `expected`.
 * @param {string} url
 * @param {{ sha256: string, bytes?: number }} expected
 * @param {{ fetchFn?: typeof fetch, subtle?: SubtleCrypto }} [io] injectable for tests
 * @returns {Promise<Uint8Array>}
 * @throws {ModelError} MODEL_MISSING when the file cannot be read, MODEL_CORRUPT when its size or hash differs
 */
export async function fetchVerified(url, expected, io = {}) {
  const fetchFn = io.fetchFn ?? globalThis.fetch.bind(globalThis);
  let res;
  try {
    res = await fetchFn(url);
  } catch (e) {
    throw new ModelError(
      "MODEL_MISSING",
      missing(),
      `fetch failed for ${url}: ${e instanceof Error ? e.message : String(e)}`,
    );
  }
  if (!res.ok) throw new ModelError("MODEL_MISSING", missing(), `HTTP ${res.status} for ${url}`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (expected.bytes != null && bytes.length !== expected.bytes) {
    throw new ModelError("MODEL_CORRUPT", corrupt(), `${url}: expected ${expected.bytes} bytes, got ${bytes.length}`);
  }
  const actual = await sha256Hex(bytes, io.subtle);
  if (actual !== expected.sha256)
    throw new ModelError("MODEL_CORRUPT", corrupt(), `${url}: expected ${expected.sha256}, got ${actual}`);
  return bytes;
}
