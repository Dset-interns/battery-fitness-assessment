package com.batteryfitness.webapp

import androidx.test.ext.junit.runners.AndroidJUnit4
import java.math.BigInteger
import java.security.AlgorithmParameters
import java.security.KeyFactory
import java.security.KeyStore
import java.security.Signature
import java.security.spec.ECGenParameterSpec
import java.security.spec.ECParameterSpec
import java.security.spec.ECPoint
import java.security.spec.ECPublicKeySpec
import java.util.Base64
import org.junit.After
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith

/**
 * Tests that need the REAL Android Keystore, so they run on a phone (the Narzo), not on a JVM:
 *
 *     cd app && ./gradlew :webapp:connectedDebugAndroidTest
 *
 * They are a skeleton: each states what must hold and checks it with the bridge logic and the real
 * KeystoreSigner / StateKeyWrapper. When they pass, paste the output (and the `hardwareBacked` /
 * `strongBox` answers printed to logcat tag BFA_KEYSTORE_TEST) into
 * docs/test-evidence/KEYSTORE-001.md. The tests delete their own keys before and after, so the
 * app's real key is not touched only if this runs on a build with a different alias: run it on a
 * test install, or accept that the key is made afresh.
 */
@RunWith(AndroidJUnit4::class)
class KeystoreSignerInstrumentedTest {
    private val signer = KeystoreSigner()
    private val logic = SigningBridgeLogic(signer, StateKeyWrapper())
    private val b64e = Base64.getEncoder()
    private val b64d = Base64.getDecoder()

    private fun deleteKeys() {
        KeyStore.getInstance("AndroidKeyStore")
            .apply { load(null) }
            .run {
                deleteEntry(KeystoreSigner.ALIAS)
                deleteEntry(StateKeyWrapper.ALIAS)
            }
    }

    @Before fun before() = deleteKeys()

    @After fun after() = deleteKeys()

    private fun field(json: String, name: String): String? =
        Regex("\"$name\":(\"((?:[^\"\\\\]|\\\\.)*)\"|true|false|null|-?\\d+)").find(json)?.let {
            it.groupValues[2].ifEmpty { it.groupValues[1] }
        }

    private fun publicKey(raw: ByteArray): java.security.PublicKey {
        val params =
            AlgorithmParameters.getInstance("EC")
                .apply { init(ECGenParameterSpec("secp256r1")) }
                .getParameterSpec(ECParameterSpec::class.java)
        val x = BigInteger(1, raw.copyOfRange(1, 33))
        val y = BigInteger(1, raw.copyOfRange(33, 65))
        return KeyFactory.getInstance("EC").generatePublic(ECPublicKeySpec(ECPoint(x, y), params))
    }

    @Test
    fun theKeyIsMadeOnceIsP256AndReportsWhereItLives() {
        val first = logic.ensureSigningKey()
        val second = logic.ensureSigningKey()
        assertEquals("true", field(first, "ok"))
        assertEquals("true", field(first, "created"))
        assertEquals("false", field(second, "created"))
        assertEquals(field(first, "publicKeyRaw"), field(second, "publicKeyRaw"))
        assertEquals(65, b64d.decode(field(first, "publicKeyRaw")).size)
        android.util.Log.i(
            "BFA_KEYSTORE_TEST",
            "hardwareBacked=${field(first, "hardwareBacked")} strongBox=${field(first, "strongBox")}",
        )
    }

    @Test
    fun aSignatureMadeByTheKeystoreVerifiesWithThePublicKeyAndOnlyOverTheSameBytes() {
        val key = b64d.decode(field(logic.ensureSigningKey(), "publicKeyRaw"))
        val doc = "{\"athlete\":\"17\",\"v\":1}".toByteArray()
        val der =
            b64d.decode(field(logic.signDeclaration(b64e.encodeToString(doc)), "signatureDer"))
        fun ok(data: ByteArray, sig: ByteArray) =
            Signature.getInstance("SHA256withECDSA")
                .apply {
                    initVerify(publicKey(key))
                    update(data)
                }
                .verify(sig)
        assertTrue(ok(doc, der))
        // one byte more
        assertFalse(ok(doc + 1, der))
        // one bit of the signature
        assertFalse(
            ok(doc, der.also { it[it.size - 1] = (it[it.size - 1].toInt() xor 1).toByte() })
        )
    }

    @Test
    fun theKeyCannotBeExported() {
        logic.ensureSigningKey()
        val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        val priv = ks.getKey(KeystoreSigner.ALIAS, null)
        // the private key's bytes never leave the Keystore
        assertTrue(priv.encoded == null)
    }

    @Test
    fun signingWithNoKeyAnswersKeyMissing() {
        assertEquals(
            "KEY_MISSING",
            field(logic.signDeclaration(b64e.encodeToString("x".toByteArray())), "code"),
        )
    }

    @Test
    fun theDataKeyRoundTripsAndTamperingOrAnotherKeyIsRefused() {
        val plain = ByteArray(32) { (it * 3).toByte() }
        val wrapped = field(logic.wrapDataKey(b64e.encodeToString(plain)), "wrapped")!!
        assertEquals(12 + 32 + 16, b64d.decode(wrapped).size)
        assertArrayEquals(plain, b64d.decode(field(logic.unwrapDataKey(wrapped), "key")))
        val altered = b64d.decode(wrapped).also { it[20] = (it[20].toInt() xor 1).toByte() }
        assertEquals(
            "BAD_WRAPPED",
            field(logic.unwrapDataKey(b64e.encodeToString(altered)), "code"),
        )
        // the Keystore loses the wrapping key (as after a factory reset or an invalidation)
        deleteKeys()
        val after = logic.unwrapDataKey(wrapped)
        // never a silent wrong answer
        assertNotEquals("true", field(after, "ok"))
    }

    @Test
    fun twoWrapsOfTheSameKeyDiffer() {
        val k = b64e.encodeToString(ByteArray(32) { 1 })
        // a fresh nonce each time
        assertNotEquals(
            field(logic.wrapDataKey(k), "wrapped"),
            field(logic.wrapDataKey(k), "wrapped"),
        )
    }
}
