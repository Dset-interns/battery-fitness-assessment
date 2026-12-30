// Encrypting what is stored on the phone: AES-256-GCM, with a fresh random 12-byte nonce for every file and the
// record's own key as the
// authenticated extra data, so a stored file cannot be swapped for another record's, or altered, without the opening
// failing.
// The AES key itself is made and kept by the Android Keystore (the native bridge wraps it); this module only uses a
// key it is given.
// Opening fails closed: any change to the nonce, the data, the tag or the record key throws SealError and returns
// nothing.
//
// Pure apart from the crypto the caller passes in (`subtle`, `random`), so Node's Web Crypto stands in for the
// phone's in tests.

export class SealError extends Error {
  /** @param {string} code @param {string} message */
  constructor(code, message) {
    super(message);
    this.name = "SealError";
    this.code = code;
  }
}

/** Nonce length in bytes: 12 is what GCM is designed for. */
export const NONCE_BYTES = 12;
/** Authentication tag length in bits. */
export const TAG_BITS = 128;

const enc = new TextEncoder();

/**
 * @param {{subtle: SubtleCrypto, random: (a: Uint8Array) => Uint8Array, key: CryptoKey, plain: Uint8Array, recordKey:
 * string}} a
 * @returns {Promise<{nonce: Uint8Array, data: Uint8Array}>}  data includes the authentication tag
 */
export async function seal({ subtle, random, key, plain, recordKey }) {
  if (!recordKey) throw new SealError("SEAL_NO_RECORD_KEY", "a stored file needs the key of its record");
  const nonce = random(new Uint8Array(NONCE_BYTES));
  const data = await subtle.encrypt(
    {
      name: "AES-GCM",
      iv: /** @type {BufferSource} */ (nonce),
      additionalData: /** @type {BufferSource} */ (enc.encode(recordKey)),
      tagLength: TAG_BITS,
    },
    key,
    /** @type {BufferSource} */ (plain),
  );
  return { nonce, data: new Uint8Array(data) };
}

/**
 * @param {{subtle: SubtleCrypto, key: CryptoKey, nonce: Uint8Array, data: Uint8Array, recordKey: string}} a
 * @returns {Promise<Uint8Array>}
 * @throws {SealError} SEAL_BAD_NONCE, or SEAL_OPEN_FAILED when the data, the tag, the nonce or the record key is not
 * the one it was sealed with
 */
export async function open({ subtle, key, nonce, data, recordKey }) {
  if (nonce.length !== NONCE_BYTES) throw new SealError("SEAL_BAD_NONCE", `the nonce must be ${NONCE_BYTES} bytes`);
  try {
    const plain = await subtle.decrypt(
      {
        name: "AES-GCM",
        iv: /** @type {BufferSource} */ (nonce),
        additionalData: /** @type {BufferSource} */ (enc.encode(recordKey)),
        tagLength: TAG_BITS,
      },
      key,
      /** @type {BufferSource} */ (data),
    );
    return new Uint8Array(plain);
  } catch {
    throw new SealError(
      "SEAL_OPEN_FAILED",
      "the stored file could not be opened: it was altered, or belongs to another record",
    );
  }
}

/**
 * One byte array for storage: nonce then data.
 * @param {{nonce: Uint8Array, data: Uint8Array}} s
 * @returns {Uint8Array}
 */
export function pack(s) {
  const out = new Uint8Array(s.nonce.length + s.data.length);
  out.set(s.nonce, 0);
  out.set(s.data, s.nonce.length);
  return out;
}

/** The inverse of pack. @param {Uint8Array} bytes @returns {{nonce: Uint8Array, data: Uint8Array}} */
export function unpack(bytes) {
  if (bytes.length < NONCE_BYTES + TAG_BITS / 8)
    throw new SealError("SEAL_TOO_SHORT", "the stored file is too short to be sealed data");
  return { nonce: bytes.subarray(0, NONCE_BYTES), data: bytes.subarray(NONCE_BYTES) };
}
