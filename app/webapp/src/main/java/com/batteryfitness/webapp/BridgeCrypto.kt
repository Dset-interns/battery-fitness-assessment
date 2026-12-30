package com.batteryfitness.webapp

import java.util.Base64

/**
 * The native side of docs/development/BRIDGE_SIGNING.md, written so that everything except the
 * Android Keystore itself runs and is tested on a plain JVM: the JSON answers, the error codes, the
 * checks on what the page sends, and the shapes of the keys. The Keystore is behind two small
 * interfaces.
 *
 * Rules the page relies on:
 * - a method NEVER throws to JavaScript: every failure is {"ok":false,"code":...,"message":...}
 *   with a short message that holds no secret;
 * - the page's bytes are signed exactly as given (no parsing, no trimming);
 * - nothing sensitive (input bytes, signatures, keys) is written to the log.
 */

/** What the signing key is, for the page. */
data class SigningKeyInfo(
    val alias: String,
    val publicKeyRaw: ByteArray,
    val hardwareBacked: Boolean,
    val strongBox: Boolean,
    val created: Boolean,
)

/** Why a Keystore call failed, in the codes of the contract. */
enum class BridgeError(val code: String) {
    KEYSTORE_UNAVAILABLE("KEYSTORE_UNAVAILABLE"),
    KEY_GENERATION_FAILED("KEY_GENERATION_FAILED"),
    KEY_MISSING("KEY_MISSING"),
    KEY_INVALIDATED("KEY_INVALIDATED"),
    BAD_INPUT("BAD_INPUT"),
    SIGN_FAILED("SIGN_FAILED"),
    BAD_WRAPPED("BAD_WRAPPED"),
    WRAP_FAILED("WRAP_FAILED"),
}

/** A Keystore failure that carries its contract code. */
class BridgeException(val error: BridgeError, message: String) : Exception(message)

/** The signing key in the Android Keystore (the real one is KeystoreSigner). */
interface SigningKeyStore {
    /** Makes the key pair if it does not exist, and says what it is. @throws BridgeException */
    fun ensureKey(): SigningKeyInfo

    /**
     * Signs with SHA256withECDSA and returns the ASN.1 DER signature. @throws BridgeException
     * KEY_MISSING, KEY_INVALIDATED, SIGN_FAILED
     */
    fun sign(data: ByteArray): ByteArray

    /** The public key if the key exists, without making it. */
    fun existing(): SigningKeyInfo?
}

/**
 * An AES-256-GCM key in the Keystore that wraps the page's data key (the real one is
 * StateKeyWrapper).
 */
interface WrapKeyStore {
    /** @return nonce || ciphertext || tag @throws BridgeException WRAP_FAILED, KEY_INVALIDATED */
    fun wrap(plainKey: ByteArray): ByteArray

    /**
     * @throws BridgeException BAD_WRAPPED when the bytes were altered or are not ours,
     *   KEY_INVALIDATED when the Keystore dropped the key
     */
    fun unwrap(wrapped: ByteArray): ByteArray
}

object Json {
    /** A JSON string literal with the characters that must be escaped. */
    fun str(s: String): String {
        val sb = StringBuilder("\"")
        for (c in s) when {
            c == '"' -> sb.append("\\\"")
            c == '\\' -> sb.append("\\\\")
            c == '\n' -> sb.append("\\n")
            c == '\r' -> sb.append("\\r")
            c == '\t' -> sb.append("\\t")
            c < ' ' -> sb.append(String.format("\\u%04x", c.code))
            else -> sb.append(c)
        }
        return sb.append('"').toString()
    }

    fun obj(vararg pairs: Pair<String, Any?>): String =
        pairs.joinToString(",", "{", "}") { (k, v) ->
            str(k) +
                ":" +
                when (v) {
                    null -> "null"
                    is Boolean,
                    is Int,
                    is Long -> v.toString()
                    is String -> str(v)
                    else -> str(v.toString())
                }
        }
}

class SigningBridgeLogic(
    private val keys: SigningKeyStore,
    private val wrap: WrapKeyStore? = null,
) {
    companion object {
        /** A declaration is a small JSON document; anything bigger is not one. */
        const val MAX_INPUT_BYTES = 64 * 1024
        const val ALIAS = "bfa_declaration_v1"
    }

    private val b64 = Base64.getEncoder()
    private val dec = Base64.getDecoder()

    private fun fail(e: BridgeError, message: String) =
        Json.obj("ok" to false, "code" to e.code, "message" to message.take(120))

    private fun failure(e: BridgeException) = fail(e.error, e.message ?: "")

    private fun keyJson(k: SigningKeyInfo) =
        arrayOf<Pair<String, Any?>>(
            "alias" to k.alias,
            "publicKeyRaw" to b64.encodeToString(k.publicKeyRaw),
            "hardwareBacked" to k.hardwareBacked,
            "strongBox" to k.strongBox,
            "created" to k.created,
        )

    fun ensureSigningKey(): String =
        try {
            val k = keys.ensureKey()
            require(k.publicKeyRaw.size == 65 && k.publicKeyRaw[0] == 4.toByte()) {
                "the Keystore gave a public key that is not a 65-byte uncompressed point"
            }
            Json.obj("ok" to true, *keyJson(k))
        } catch (e: BridgeException) {
            failure(e)
        } catch (e: Exception) {
            fail(BridgeError.KEY_GENERATION_FAILED, e.javaClass.simpleName)
        }

    fun signingKeyStatus(): String =
        try {
            val k = keys.existing()
            if (k == null) Json.obj("ok" to true, "exists" to false, "publicKeyRaw" to null)
            else
                Json.obj(
                    "ok" to true,
                    "exists" to true,
                    "publicKeyRaw" to b64.encodeToString(k.publicKeyRaw),
                )
        } catch (e: BridgeException) {
            failure(e)
        } catch (e: Exception) {
            fail(BridgeError.KEYSTORE_UNAVAILABLE, e.javaClass.simpleName)
        }

    fun signDeclaration(canonicalBase64: String?): String {
        val bytes =
            try {
                if (canonicalBase64.isNullOrEmpty()) null else dec.decode(canonicalBase64)
            } catch (e: IllegalArgumentException) {
                null
            }
        if (bytes == null || bytes.isEmpty() || bytes.size > MAX_INPUT_BYTES)
            return fail(BridgeError.BAD_INPUT, "not base64, empty, or over 64 KB")
        return try {
            val info =
                keys.existing()
                    ?: return fail(BridgeError.KEY_MISSING, "call ensureSigningKey first")
            val sig = keys.sign(bytes)
            Json.obj(
                "ok" to true,
                "signatureDer" to b64.encodeToString(sig),
                "publicKeyRaw" to b64.encodeToString(info.publicKeyRaw),
            )
        } catch (e: BridgeException) {
            failure(e)
        } catch (e: Exception) {
            fail(BridgeError.SIGN_FAILED, e.javaClass.simpleName)
        }
    }

    fun ensureStateWrapKey(): String =
        if (wrap == null) fail(BridgeError.KEYSTORE_UNAVAILABLE, "no wrapping key store")
        else Json.obj("ok" to true, "alias" to "bfa_state_wrap_v1")

    fun wrapDataKey(plainKeyBase64: String?): String {
        val w = wrap ?: return fail(BridgeError.KEYSTORE_UNAVAILABLE, "no wrapping key store")
        val plain =
            try {
                if (plainKeyBase64.isNullOrEmpty()) null else dec.decode(plainKeyBase64)
            } catch (e: IllegalArgumentException) {
                null
            }
        if (plain == null || plain.size != 32)
            return fail(BridgeError.BAD_INPUT, "the data key must be 32 bytes in base64")
        return try {
            Json.obj("ok" to true, "wrapped" to b64.encodeToString(w.wrap(plain)))
        } catch (e: BridgeException) {
            failure(e)
        } catch (e: Exception) {
            fail(BridgeError.WRAP_FAILED, e.javaClass.simpleName)
        }
    }

    fun unwrapDataKey(wrappedBase64: String?): String {
        val w = wrap ?: return fail(BridgeError.KEYSTORE_UNAVAILABLE, "no wrapping key store")
        val bytes =
            try {
                if (wrappedBase64.isNullOrEmpty()) null else dec.decode(wrappedBase64)
            } catch (e: IllegalArgumentException) {
                null
            }
        if (bytes == null || bytes.size < 12 + 16 + 32)
            return fail(BridgeError.BAD_WRAPPED, "not a wrapped key")
        return try {
            Json.obj("ok" to true, "key" to b64.encodeToString(w.unwrap(bytes)))
        } catch (e: BridgeException) {
            failure(e)
        } catch (e: Exception) {
            fail(BridgeError.BAD_WRAPPED, e.javaClass.simpleName)
        }
    }
}
