package com.batteryfitness.webapp

import java.math.BigInteger
import java.security.KeyPairGenerator
import java.security.Signature
import java.security.interfaces.ECPublicKey
import java.security.spec.ECGenParameterSpec
import java.util.Base64
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * JVM tests of the bridge's logic, with a software key standing in for the Keystore (the Keystore
 * itself is tested on a phone: see androidTest). Run: cd app && ./gradlew :webapp:testDebugUnitTest
 */
class SigningBridgeLogicTest {
    private val b64e = Base64.getEncoder()
    private val b64d = Base64.getDecoder()

    /**
     * A software EC P-256 key that behaves like the Keystore key: DER signatures, a 65-byte raw
     * point.
     */
    private class SoftKeys(val failWith: BridgeException? = null) : SigningKeyStore {
        private val pair =
            KeyPairGenerator.getInstance("EC")
                .apply { initialize(ECGenParameterSpec("secp256r1")) }
                .generateKeyPair()
        var made = false
        var signed = 0

        fun info(created: Boolean) =
            SigningKeyInfo(
                "bfa_declaration_v1",
                rawPoint(pair.public as ECPublicKey),
                hardwareBacked = false,
                strongBox = false,
                created = created,
            )

        override fun ensureKey(): SigningKeyInfo {
            failWith?.let { throw it }
            val c = !made
            made = true
            return info(c)
        }

        override fun existing(): SigningKeyInfo? = if (made) info(false) else null

        override fun sign(data: ByteArray): ByteArray {
            failWith?.let { throw it }
            signed++
            return Signature.getInstance("SHA256withECDSA")
                .apply {
                    initSign(pair.private)
                    update(data)
                }
                .sign()
        }

        fun verify(data: ByteArray, der: ByteArray) =
            Signature.getInstance("SHA256withECDSA")
                .apply {
                    initVerify(pair.public)
                    update(data)
                }
                .verify(der)

        companion object {
            fun rawPoint(k: ECPublicKey): ByteArray {
                fun f(v: BigInteger): ByteArray {
                    val b = v.toByteArray()
                    val o = ByteArray(32)
                    val s = if (b.size > 32) b.copyOfRange(b.size - 32, b.size) else b
                    System.arraycopy(s, 0, o, 32 - s.size, s.size)
                    return o
                }
                return byteArrayOf(4) + f(k.w.affineX) + f(k.w.affineY)
            }
        }
    }

    /**
     * A fake wrapping store: XOR with a fixed pad plus a checksum, so tampering is detectable
     * without the Keystore.
     */
    private class SoftWrap : WrapKeyStore {
        override fun wrap(plainKey: ByteArray): ByteArray =
            ByteArray(12) { 7 } +
                plainKey.map { (it.toInt() xor 0x5a).toByte() } +
                ByteArray(16) { (plainKey.sum() and 0xff).toByte() }

        override fun unwrap(wrapped: ByteArray): ByteArray {
            val body =
                wrapped
                    .copyOfRange(12, wrapped.size - 16)
                    .map { (it.toInt() xor 0x5a).toByte() }
                    .toByteArray()
            if (
                wrapped.copyOfRange(wrapped.size - 16, wrapped.size).any {
                    it != (body.sum() and 0xff).toByte()
                }
            )
                throw BridgeException(BridgeError.BAD_WRAPPED, "altered")
            return body
        }
    }

    /** A very small reader for the flat JSON the bridge writes. */
    private fun field(json: String, name: String): String? =
        Regex("\"$name\":(\"((?:[^\"\\\\]|\\\\.)*)\"|true|false|null|-?\\d+)").find(json)?.let {
            it.groupValues[2].ifEmpty { it.groupValues[1] }
        }

    @Test
    fun ensureSigningKeyGivesA65BytePointAndSaysItWasCreatedOnlyTheFirstTime() {
        val logic = SigningBridgeLogic(SoftKeys())
        val a = logic.ensureSigningKey()
        val b = logic.ensureSigningKey()
        assertEquals("true", field(a, "ok"))
        assertEquals("true", field(a, "created"))
        assertEquals("false", field(b, "created"))
        val raw = b64d.decode(field(a, "publicKeyRaw"))
        assertEquals(65, raw.size)
        assertEquals(4, raw[0].toInt())
        assertEquals("bfa_declaration_v1", field(a, "alias"))
    }

    @Test
    fun theSignatureVerifiesOverExactlyTheBytesTheDeclarationHad() {
        val keys = SoftKeys()
        val logic = SigningBridgeLogic(keys)
        logic.ensureSigningKey()
        val doc = "{\"athlete\":\"17\",\"v\":1}".toByteArray()
        val ans = logic.signDeclaration(b64e.encodeToString(doc))
        assertEquals("true", field(ans, "ok"))
        assertTrue(keys.verify(doc, b64d.decode(field(ans, "signatureDer"))))
        // one byte more: no
        assertFalse(keys.verify(doc + 32, b64d.decode(field(ans, "signatureDer"))))
        assertEquals(field(logic.ensureSigningKey(), "publicKeyRaw"), field(ans, "publicKeyRaw"))
    }

    @Test
    fun signingBeforeTheKeyExistsAnswersKeyMissingAndSignsNothing() {
        val keys = SoftKeys()
        val ans = SigningBridgeLogic(keys).signDeclaration(b64e.encodeToString("x".toByteArray()))
        assertEquals("false", field(ans, "ok"))
        assertEquals("KEY_MISSING", field(ans, "code"))
        assertEquals(0, keys.signed)
    }

    @Test
    fun badInputIsRefusedWithoutSigning() {
        val keys = SoftKeys()
        val logic = SigningBridgeLogic(keys)
        logic.ensureSigningKey()
        for (bad in
            listOf(
                null,
                "",
                "***not base64***",
                b64e.encodeToString(ByteArray(SigningBridgeLogic.MAX_INPUT_BYTES + 1)),
            )) {
            val ans = logic.signDeclaration(bad)
            assertEquals("input: ${bad?.take(10)}", "BAD_INPUT", field(ans, "code"))
        }
        assertEquals(0, keys.signed)
    }

    @Test
    fun aKeystoreFailureBecomesItsContractCodeAndNeverEscapes() {
        for (e in BridgeError.values()) {
            val logic = SigningBridgeLogic(SoftKeys(BridgeException(e, "boom \"quoted\"\nline")))
            val a = logic.ensureSigningKey()
            assertEquals("false", field(a, "ok"))
            assertEquals(e.code, field(a, "code"))
        }
        val logic =
            SigningBridgeLogic(
                object : SigningKeyStore {
                    override fun ensureKey() = throw IllegalStateException("secret detail")

                    override fun existing(): SigningKeyInfo? = throw RuntimeException("x")

                    override fun sign(data: ByteArray): ByteArray = throw RuntimeException("x")
                }
            )
        assertEquals("KEY_GENERATION_FAILED", field(logic.ensureSigningKey(), "code"))
        assertEquals("KEYSTORE_UNAVAILABLE", field(logic.signingKeyStatus(), "code"))
        // the message holds the exception's class, never its text
        assertFalse(logic.ensureSigningKey().contains("secret detail"))
    }

    @Test
    fun keyInvalidatedIsReportedAsSuch() {
        val keys =
            object : SigningKeyStore {
                val soft = SoftKeys().also { it.ensureKey() }

                override fun ensureKey() = soft.ensureKey()

                override fun existing() = soft.existing()

                override fun sign(data: ByteArray): ByteArray =
                    throw BridgeException(BridgeError.KEY_INVALIDATED, "dropped")
            }
        assertEquals(
            "KEY_INVALIDATED",
            field(
                SigningBridgeLogic(keys).signDeclaration(b64e.encodeToString("x".toByteArray())),
                "code",
            ),
        )
    }

    @Test
    fun aKeystoreThatReturnsABadPublicKeyIsRefused() {
        val bad =
            object : SigningKeyStore {
                override fun ensureKey() = SigningKeyInfo("a", ByteArray(33), false, false, true)

                override fun existing(): SigningKeyInfo? = null

                override fun sign(data: ByteArray) = ByteArray(0)
            }
        assertEquals("false", field(SigningBridgeLogic(bad).ensureSigningKey(), "ok"))
    }

    @Test
    fun statusHasNoSideEffects() {
        val keys = SoftKeys()
        val logic = SigningBridgeLogic(keys)
        assertEquals("false", field(logic.signingKeyStatus(), "exists"))
        assertFalse(keys.made)
        logic.ensureSigningKey()
        assertEquals("true", field(logic.signingKeyStatus(), "exists"))
    }

    @Test
    fun theDataKeyIsWrappedAndUnwrappedAndTamperingIsRefused() {
        val logic = SigningBridgeLogic(SoftKeys(), SoftWrap())
        val key = ByteArray(32) { it.toByte() }
        val w = field(logic.wrapDataKey(b64e.encodeToString(key)), "wrapped")!!
        assertEquals(b64e.encodeToString(key), field(logic.unwrapDataKey(w), "key"))
        val altered = b64d.decode(w).also { it[20] = (it[20].toInt() xor 1).toByte() }
        assertEquals(
            "BAD_WRAPPED",
            field(logic.unwrapDataKey(b64e.encodeToString(altered)), "code"),
        )
    }

    @Test
    fun wrappingRefusesAKeyThatIsNot32BytesAndWrappedInputThatIsTooShort() {
        val logic = SigningBridgeLogic(SoftKeys(), SoftWrap())
        for (bad in listOf(null, "", b64e.encodeToString(ByteArray(16)), "***")) assertEquals(
            "BAD_INPUT",
            field(logic.wrapDataKey(bad), "code"),
        )
        for (bad in listOf(null, "", b64e.encodeToString(ByteArray(10)), "***")) assertEquals(
            "BAD_WRAPPED",
            field(logic.unwrapDataKey(bad), "code"),
        )
    }

    @Test
    fun withoutAWrappingStoreTheWrapMethodsSayTheKeystoreIsUnavailable() {
        val logic = SigningBridgeLogic(SoftKeys())
        assertEquals(
            "KEYSTORE_UNAVAILABLE",
            field(logic.wrapDataKey(b64e.encodeToString(ByteArray(32))), "code"),
        )
        assertEquals(
            "KEYSTORE_UNAVAILABLE",
            field(logic.unwrapDataKey(b64e.encodeToString(ByteArray(60))), "code"),
        )
        assertEquals("KEYSTORE_UNAVAILABLE", field(logic.ensureStateWrapKey(), "code"))
    }

    @Test
    fun jsonEscapesWhatMustBeEscaped() {
        assertEquals("\"a\\\"b\\\\c\\nd\\u0001\"", Json.str("a\"b\\c\nd\u0001"))
        assertEquals(
            "{\"a\":null,\"b\":true,\"c\":3,\"d\":\"x\"}",
            Json.obj("a" to null, "b" to true, "c" to 3, "d" to "x"),
        )
    }
}
