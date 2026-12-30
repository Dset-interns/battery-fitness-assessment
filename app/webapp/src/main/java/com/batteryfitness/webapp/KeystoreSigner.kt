package com.batteryfitness.webapp

import android.os.Build
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyInfo
import android.security.keystore.KeyPermanentlyInvalidatedException
import android.security.keystore.KeyProperties
import android.security.keystore.StrongBoxUnavailableException
import java.math.BigInteger
import java.security.KeyFactory
import java.security.KeyPairGenerator
import java.security.KeyStore
import java.security.PrivateKey
import java.security.Signature
import java.security.UnrecoverableKeyException
import java.security.interfaces.ECPublicKey
import java.security.spec.ECGenParameterSpec
import javax.crypto.AEADBadTagException
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * The signing key of docs/development/BRIDGE_SIGNING.md: EC P-256 in the Android Keystore, purpose
 * SIGN, SHA-256, not exportable, no user authentication. StrongBox when the phone has it, otherwise
 * the trusted execution environment. The key is made the first time it is asked for. Untested on a
 * JVM by design (it needs the Keystore): see src/androidTest/.../KeystoreSignerInstrumentedTest.kt,
 * to be run on the Narzo.
 */
class KeystoreSigner : SigningKeyStore {
    companion object {
        const val ALIAS = SigningBridgeLogic.ALIAS
        private const val PROVIDER = "AndroidKeyStore"

        /** The 65-byte uncompressed point 0x04 || X || Y, each coordinate padded to 32 bytes. */
        fun rawPoint(key: ECPublicKey): ByteArray {
            fun fixed(v: BigInteger): ByteArray {
                val b = v.toByteArray()
                val out = ByteArray(32)
                // drop the sign byte
                val src = if (b.size > 32) b.copyOfRange(b.size - 32, b.size) else b
                System.arraycopy(src, 0, out, 32 - src.size, src.size)
                return out
            }
            return byteArrayOf(4) + fixed(key.w.affineX) + fixed(key.w.affineY)
        }
    }

    private val store: KeyStore
        get() = KeyStore.getInstance(PROVIDER).apply { load(null) }

    override fun existing(): SigningKeyInfo? {
        val ks =
            try {
                store
            } catch (e: Exception) {
                throw BridgeException(
                    BridgeError.KEYSTORE_UNAVAILABLE,
                    "the Android Keystore cannot be opened",
                )
            }
        val cert = ks.getCertificate(ALIAS) ?: return null
        val pub = cert.publicKey as? ECPublicKey ?: return null
        val priv =
            try {
                ks.getKey(ALIAS, null) as? PrivateKey
            } catch (e: Exception) {
                null
            }
        val level = priv?.let { levelOf(it) } ?: Pair(false, false)
        return SigningKeyInfo(ALIAS, rawPoint(pub), level.first, level.second, false)
    }

    override fun ensureKey(): SigningKeyInfo {
        existing()?.let {
            return it
        }
        try {
            generate(strongBox = Build.VERSION.SDK_INT >= 28)
        } catch (e: StrongBoxUnavailableException) {
            // no StrongBox on this phone: the TEE
            generate(strongBox = false)
        } catch (e: Exception) {
            if (Build.VERSION.SDK_INT >= 28)
                try {
                    generate(strongBox = false)
                } catch (e2: Exception) {
                    throw BridgeException(
                        BridgeError.KEY_GENERATION_FAILED,
                        e2.javaClass.simpleName,
                    )
                }
            else throw BridgeException(BridgeError.KEY_GENERATION_FAILED, e.javaClass.simpleName)
        }
        val k =
            existing()
                ?: throw BridgeException(
                    BridgeError.KEY_GENERATION_FAILED,
                    "the key was not found after it was made",
                )
        return k.copy(created = true)
    }

    private fun generate(strongBox: Boolean) {
        val spec =
            KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_SIGN)
                .setAlgorithmParameterSpec(ECGenParameterSpec("secp256r1"))
                .setDigests(KeyProperties.DIGEST_SHA256)
                .setUserAuthenticationRequired(false)
                .apply { if (strongBox && Build.VERSION.SDK_INT >= 28) setIsStrongBoxBacked(true) }
                .build()
        KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_EC, PROVIDER)
            .apply { initialize(spec) }
            .generateKeyPair()
    }

    /** (hardware backed, StrongBox) from the key's own report. */
    private fun levelOf(priv: PrivateKey): Pair<Boolean, Boolean> =
        try {
            val info =
                KeyFactory.getInstance(priv.algorithm, PROVIDER)
                    .getKeySpec(priv, KeyInfo::class.java)
            if (Build.VERSION.SDK_INT >= 31) {
                val l = info.securityLevel
                Pair(
                    l == KeyProperties.SECURITY_LEVEL_TRUSTED_ENVIRONMENT ||
                        l == KeyProperties.SECURITY_LEVEL_STRONGBOX,
                    l == KeyProperties.SECURITY_LEVEL_STRONGBOX,
                )
            } else {
                @Suppress("DEPRECATION") Pair(info.isInsideSecureHardware, false)
            }
        } catch (e: Exception) {
            Pair(false, false)
        }

    override fun sign(data: ByteArray): ByteArray {
        val priv =
            try {
                store.getKey(ALIAS, null) as? PrivateKey
            } catch (e: KeyPermanentlyInvalidatedException) {
                throw BridgeException(
                    BridgeError.KEY_INVALIDATED,
                    "the Keystore dropped the signing key",
                )
            } catch (e: UnrecoverableKeyException) {
                throw BridgeException(
                    BridgeError.KEY_INVALIDATED,
                    "the signing key cannot be used any more",
                )
            } ?: throw BridgeException(BridgeError.KEY_MISSING, "there is no signing key")
        return try {
            Signature.getInstance("SHA256withECDSA")
                .apply {
                    initSign(priv)
                    update(data)
                }
                .sign()
        } catch (e: KeyPermanentlyInvalidatedException) {
            throw BridgeException(
                BridgeError.KEY_INVALIDATED,
                "the Keystore dropped the signing key",
            )
        } catch (e: Exception) {
            throw BridgeException(BridgeError.SIGN_FAILED, e.javaClass.simpleName)
        }
    }
}

/**
 * The AES-256-GCM key that wraps the page's data key (docs/development/BRIDGE_SIGNING.md, wrapped
 * storage key). The Keystore holds the key and never lets it out; the page holds only the wrapped
 * data key, which is useless without this phone's Keystore. Wrapped form: 12-byte nonce ||
 * ciphertext || 16-byte tag.
 */
class StateKeyWrapper : WrapKeyStore {
    companion object {
        const val ALIAS = "bfa_state_wrap_v1"
        private const val PROVIDER = "AndroidKeyStore"
        private const val NONCE = 12
        private const val TAG_BITS = 128
    }

    private fun key(): SecretKey {
        val ks = KeyStore.getInstance(PROVIDER).apply { load(null) }
        (try {
                ks.getKey(ALIAS, null)
            } catch (e: Exception) {
                throw BridgeException(
                    BridgeError.KEY_INVALIDATED,
                    "the wrapping key cannot be used any more",
                )
            }
                as? SecretKey)
            ?.let {
                return it
            }
        val spec =
            KeyGenParameterSpec.Builder(
                    ALIAS,
                    KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT,
                )
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .setRandomizedEncryptionRequired(true)
                .setUserAuthenticationRequired(false)
                .build()
        return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, PROVIDER)
            .apply { init(spec) }
            .generateKey()
    }

    override fun wrap(plainKey: ByteArray): ByteArray =
        try {
            // the Keystore picks the nonce
            val c =
                Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.ENCRYPT_MODE, key()) }
            c.iv + c.doFinal(plainKey)
        } catch (e: BridgeException) {
            throw e
        } catch (e: Exception) {
            throw BridgeException(BridgeError.WRAP_FAILED, e.javaClass.simpleName)
        }

    override fun unwrap(wrapped: ByteArray): ByteArray {
        if (wrapped.size < NONCE + TAG_BITS / 8)
            throw BridgeException(BridgeError.BAD_WRAPPED, "too short")
        return try {
            val c =
                Cipher.getInstance("AES/GCM/NoPadding").apply {
                    init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(TAG_BITS, wrapped, 0, NONCE))
                }
            c.doFinal(wrapped, NONCE, wrapped.size - NONCE)
        } catch (e: BridgeException) {
            throw e
        } catch (e: AEADBadTagException) {
            throw BridgeException(BridgeError.BAD_WRAPPED, "altered, or not wrapped by this phone")
        } catch (e: Exception) {
            throw BridgeException(BridgeError.BAD_WRAPPED, e.javaClass.simpleName)
        }
    }
}
