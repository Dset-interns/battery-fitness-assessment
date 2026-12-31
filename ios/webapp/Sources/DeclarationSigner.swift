import Foundation
import Security

/// The signing key of docs/development/BRIDGE_SIGNING.md on an iPhone: EC P-256 in the Secure Enclave, not exportable, made the
/// first time it is asked for. The answers are the same JSON texts the Android app gives (BridgeCrypto.kt), so the page reads
/// both in the same way. A failure is always an answer with a code, never a crash, and nothing secret is written to a log.
final class DeclarationSigner {
    static let alias = "bfa_declaration_v1"
    /// A declaration is a small JSON document; anything bigger is not one.
    static let maxInputBytes = 64 * 1024

    private let tag = Data(DeclarationSigner.alias.utf8)

    private enum Failure: Error {
        case code(String, String)
    }

    /// Answers one question of the page, or nil when it is not one of ours.
    func answer(_ op: String, _ argument: String) -> String? {
        switch op {
        case "ensureSigningKey": return reply { try self.ensure() }
        case "signingKeyStatus": return reply { try self.status() }
        case "signDeclaration": return reply { try self.sign(argument) }
        default: return nil
        }
    }

    private func reply(_ work: () throws -> [String: Any]) -> String {
        var out: [String: Any]
        do {
            out = try work()
            out["ok"] = true
        } catch Failure.code(let code, let message) {
            out = ["ok": false, "code": code, "message": String(message.prefix(120))]
        } catch {
            out = ["ok": false, "code": "SIGN_FAILED", "message": "unexpected error"]
        }
        guard let data = try? JSONSerialization.data(withJSONObject: out) else {
            return #"{"ok":false,"code":"SIGN_FAILED","message":"no answer"}"#
        }
        return String(decoding: data, as: UTF8.self)
    }

    private func ensure() throws -> [String: Any] {
        if let key = try find() { return try describe(key, created: false) }
        return try describe(try make(), created: true)
    }

    private func status() throws -> [String: Any] {
        guard let key = try find() else { return ["exists": false, "publicKeyRaw": NSNull()] }
        return ["exists": true, "publicKeyRaw": try rawPoint(key).base64EncodedString()]
    }

    private func sign(_ base64: String) throws -> [String: Any] {
        guard let bytes = Data(base64Encoded: base64), !bytes.isEmpty, bytes.count <= Self.maxInputBytes else {
            throw Failure.code("BAD_INPUT", "not base64, empty, or over 64 KB")
        }
        guard let key = try find() else { throw Failure.code("KEY_MISSING", "call ensureSigningKey first") }
        // SHA-256 of the bytes, then ECDSA; the answer is ASN.1 DER, as on Android
        guard let der = SecKeyCreateSignature(key, .ecdsaSignatureMessageX962SHA256, bytes as CFData, nil) as Data? else {
            throw Failure.code("SIGN_FAILED", "the key could not sign")
        }
        return ["signatureDer": der.base64EncodedString(), "publicKeyRaw": try rawPoint(key).base64EncodedString()]
    }

    // MARK: - The key

    private func find() throws -> SecKey? {
        let query: [String: Any] = [
            kSecClass as String: kSecClassKey,
            kSecAttrApplicationTag as String: tag,
            kSecAttrKeyType as String: kSecAttrKeyTypeECSECPrimeRandom,
            kSecAttrKeyClass as String: kSecAttrKeyClassPrivate,
            kSecReturnRef as String: true,
        ]
        var item: CFTypeRef?
        let result = SecItemCopyMatching(query as CFDictionary, &item)
        if result == errSecItemNotFound { return nil }
        guard result == errSecSuccess, let found = item, CFGetTypeID(found) == SecKeyGetTypeID() else {
            throw Failure.code("KEYSTORE_UNAVAILABLE", "the keychain answered \(result)")
        }
        return (found as! SecKey)
    }

    private func make() throws -> SecKey {
        var flags: SecAccessControlCreateFlags = []
        var attributes: [String: Any] = [
            kSecAttrKeyType as String: kSecAttrKeyTypeECSECPrimeRandom,
            kSecAttrKeySizeInBits as String: 256,
        ]
        #if !targetEnvironment(simulator)
        // every iPhone that runs iOS 15 has a Secure Enclave; the simulator has none
        flags = .privateKeyUsage
        attributes[kSecAttrTokenID as String] = kSecAttrTokenIDSecureEnclave
        #endif
        guard let access = SecAccessControlCreateWithFlags(
            nil, kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly, flags, nil
        ) else { throw Failure.code("KEY_GENERATION_FAILED", "no access control") }
        attributes[kSecPrivateKeyAttrs as String] = [
            kSecAttrIsPermanent as String: true,
            kSecAttrApplicationTag as String: tag,
            kSecAttrAccessControl as String: access,
        ] as [String: Any]
        var error: Unmanaged<CFError>?
        guard let key = SecKeyCreateRandomKey(attributes as CFDictionary, &error) else {
            let code = error.map { CFErrorGetCode($0.takeRetainedValue()) } ?? 0
            throw Failure.code("KEY_GENERATION_FAILED", "error \(code)")
        }
        return key
    }

    /// The public key as the 65-byte uncompressed point 0x04 || X || Y.
    private func rawPoint(_ key: SecKey) throws -> Data {
        guard let pub = SecKeyCopyPublicKey(key), let raw = SecKeyCopyExternalRepresentation(pub, nil) as Data?,
              raw.count == 65, raw.first == 4 else {
            throw Failure.code("KEYSTORE_UNAVAILABLE", "the public key is not a 65-byte uncompressed point")
        }
        return raw
    }

    private func describe(_ key: SecKey, created: Bool) throws -> [String: Any] {
        let attributes = SecKeyCopyAttributes(key) as? [String: Any]
        let token = attributes?[kSecAttrTokenID as String] as? String
        return [
            "alias": Self.alias,
            "publicKeyRaw": try rawPoint(key).base64EncodedString(),
            "hardwareBacked": token == (kSecAttrTokenIDSecureEnclave as String),
            "strongBox": false,
            "created": created,
        ]
    }
}
