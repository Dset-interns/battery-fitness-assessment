# Android bridge: signing and the wrapped storage key (contract for the native side)

> **Status 3 Dec 2026:** the native side is **drafted** as the fallback (Maushmi had not started it): `BridgeCrypto.kt` (the logic, JSON answers and error codes, JVM-tested: 12 unit tests pass with `cd app && ./gradlew :webapp:testDebugUnitTest`), `KeystoreSigner.kt` (the P-256 signing key and the AES wrapping key in the Android Keystore), the six bridge methods and the location prompt in `WebAppActivity.kt`, and the `ACCESS_FINE_LOCATION` manifest entry. `src/androidTest/.../KeystoreSignerInstrumentedTest.kt` is a skeleton of the tests that need the real Keystore; it compiles; **it has not been run on a phone**. Run `cd app && ./gradlew :webapp:connectedDebugAndroidTest` on the Narzo, then record the output and the `hardwareBacked`/`strongBox` answers in `docs/test-evidence/KEYSTORE-001.md`. Maushmi owns review and the device run.

Written 2 Dec 2026 so that the native side (Maushmi, block C step 2) and the web side (`src/integrity/signer.js`) are built against the same contract. The web side is finished and tested against a software stand-in for the Keystore. **Nothing here needs the team's release keystore or any password:** the signing key is made by the phone itself inside the Android Keystore the first time it is asked for, and never leaves it.

The iPhone app offers the three signing methods with the same answers on `window.NativeBridge` (`ios/webapp/Sources/DeclarationSigner.swift`, key in the Secure Enclave). Not yet tested on a device.

## Methods on `AndroidBridge` (`@JavascriptInterface`, all return a JSON string, never throw to JavaScript)

### `ensureSigningKey(): String`
Creates the key pair if it does not exist, then returns its public half.
- Key: alias `bfa_declaration_v1`, EC curve `secp256r1` (P-256), purpose `SIGN`, digest `SHA-256`, **not exportable**, `setUserAuthenticationRequired(false)`, `setInvalidatedByBiometricEnrollment(false)`. Use StrongBox when the phone has it (`setIsStrongBoxBacked(true)`, fall back to the TEE if `StrongBoxUnavailableException`).
- Success: `{"ok":true,"alias":"bfa_declaration_v1","publicKeyRaw":"<base64 of the 65-byte uncompressed point 0x04||X||Y>","hardwareBacked":true|false,"strongBox":true|false,"created":true|false}`
- Failure: `{"ok":false,"code":"KEYSTORE_UNAVAILABLE"|"KEY_GENERATION_FAILED","message":"<short text, no secrets>"}`

### `signDeclaration(canonicalBase64: String): String`
Signs the bytes. The input is the base64 of the exact canonical bytes the web side built (UTF-8 JSON); sign them as given: `Signature.getInstance("SHA256withECDSA")`. Do not parse, trim or re-encode them.
- Success: `{"ok":true,"signatureDer":"<base64 of the ASN.1 DER signature as the Keystore returns it>","publicKeyRaw":"<same as above>"}`
- Failure, with a stable `code`: `KEY_MISSING` (call `ensureSigningKey` first), `KEY_INVALIDATED` (the Keystore dropped the key, for example after a lock-screen change: the web side then refuses to sign and tells the assessor), `BAD_INPUT` (not base64, empty, or over 64 KB), `SIGN_FAILED`.
- Never log the input or the signature to logcat.

### `signingKeyStatus(): String`
`{"ok":true,"exists":true|false,"publicKeyRaw":"<b64>"|null}`. No side effects. Used by the About screen and the registration with the server.

### Not yet needed (block C step 5): `wrapKey` / `unwrapKey` for the AES state key
Planned contract: an AES-256 key `bfa_state_wrap_v1` in the Keystore; `wrapNewDataKey(): {ok, wrappedKey, keyId}` returns a fresh random 256-bit data key encrypted (AES-GCM) under it; `unwrapDataKey(wrappedKey): {ok, key}` returns the data key for the page to import as a non-extractable WebCrypto key. To be specified when step 5 starts.

## What the web side does with the answer (`src/integrity/signer.js`)
1. Builds the declaration (`buildDeclaration`: fails closed without both confirmations, a video hash, and a location hash or a reason).
2. Calls `signDeclaration` with the canonical bytes in base64.
3. **Checks the answer before trusting it:** the signature must parse as DER, the public key must be 65 bytes starting with 0x04, and the signature must verify (WebCrypto ECDSA P-256) against those exact bytes. A signature that does not verify is refused: `SIGN_VERIFY_FAILED`. The Keystore is trusted to hold the key, not to be right.
4. Stores `{ canonical, signatureDer, publicKeyRaw }` with the attempt. The server verifies the same bytes with the public key it has registered for that device (`backend/app/declaration.py`).
5. If there is no bridge (a plain browser, the iPhone build), or the bridge answers `ok:false`, the attempt is **marked unsigned with the reason**; it stays on the phone and is never uploaded as if it were signed.

## Test for the native side (tamper test on a real device)
`tools/android/signing_check.mjs` (written with the web side) drives the real WebView over adb: asks the bridge for the key and a signature of a known declaration, verifies it in the page, flips one byte and shows the verification fail, and prints the key's `hardwareBacked` flag. Run it on the Narzo once `ensureSigningKey` and `signDeclaration` exist.

## Location for the sidecar (block C step 4: native part)
The page asks for the position with `navigator.geolocation.getCurrentPosition` **only for a person who ticked the optional location item of the consent form** (`src/integrity/position.js`); for everyone else the phone is never asked. For the WebView to answer, the native side needs:
- `<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />` in the manifest (the release-hygiene check already allows exactly this one extra permission), requested at run time only when the page asks;
- `webView.settings.setGeolocationEnabled(true)` and `WebChromeClient.onGeolocationPermissionsShowPrompt(origin, callback)` that asks the Android permission and then calls `callback.invoke(origin, granted, false)` (do not remember the choice: `retain = false`);
- nothing else: no background location, no coarse-only fallback, no location service.
If the permission is refused the page records "no fix: permission_denied" in the signed declaration and the test carries on.

## Wrapped storage key (block C step 5: contract, to be built after signing)
The page encrypts what it stores (planned/seal.js: AES-256-GCM, a fresh nonce per file, the record key as authenticated data). It never holds the master key; the Android Keystore does.
- `ensureStateWrapKey(): {ok, alias: "bfa_state_wrap_v1", created}`: an AES-256 key in the Keystore, purposes `ENCRYPT|DECRYPT`, block mode GCM, no padding, randomized encryption required, not exportable, StrongBox when present.
- `wrapDataKey(plainKeyBase64): {ok, wrapped: "<b64 of nonce||ciphertext||tag>"}`: the page makes a random 256-bit data key with `crypto.getRandomValues`, hands it to the bridge once, and stores only the wrapped form (in localStorage; it is useless without the Keystore key).
- `unwrapDataKey(wrappedBase64): {ok, key: "<b64>"}`: at app start; the page imports it as a non-extractable WebCrypto key, then drops the bytes. A failure (`KEY_INVALIDATED`, `BAD_WRAPPED`) means the stored data cannot be read on this phone: the page says so and does not pretend otherwise; synced data is safe on the server.
- A phone without the bridge (a browser, the iPhone build until it has its own Keychain bridge) stores unencrypted and the About screen says "storage not encrypted".
