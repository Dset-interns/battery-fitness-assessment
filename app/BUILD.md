# Building the Android app

The shipping Android build is the module `webapp`: the same web app that runs in the iPhone and Android browsers
(`ios/iphone-pwa/`), shown in a WebView from the APK's own assets. The pose-AI runtime and models are inside the APK, so the
whole battery works with no network.

## Needs

- JDK 17
- Android SDK with platform 37 (`compileSdk 37`) and build-tools; `ANDROID_HOME` set
- Python 3 (for the one download below)
- Internet the first time, for Gradle and the AndroidX/AGP artifacts and the pose-AI files

## Debug APK

```bash
# The pose models (ios/iphone-pwa/models) and the runtime (ios/iphone-pwa/vendor) are committed; the build verifies their SHA-256.
cd app
./gradlew :webapp:assembleDebug
# app/webapp/build/outputs/apk/debug/DSeT_BatteryTest_v0.2.0-debug.apk
```

## Signed release APK

The release APK is named `DSeT_BatteryTest_vX.Y.apk` (X.Y are the first two parts of `versionName`, so 0.2.0 gives `DSeT_BatteryTest_v0.2.apk`).
A release build is **never** unsigned or debug-signed: without a keystore it stops at once with a message saying what is missing.

Make the keystore once, keep it outside the repository and back it up. Every update of the app must be signed with the same one,
and a lost keystore cannot be replaced.

```bash
keytool -genkeypair -keystore ~/dset-release.jks -alias dset -keyalg RSA -keysize 2048 -validity 10000
```

Give the build the keystore in one of two ways. Environment variables win over the file.

```bash
# 1. environment variables (nothing is written to disk)
export BFA_KEYSTORE_FILE=~/dset-release.jks BFA_KEY_ALIAS=dset
export BFA_KEYSTORE_PASSWORD=... BFA_KEY_PASSWORD=...

# 2. or the gitignored file app/keystore.properties (storeFile, storePassword, keyAlias, keyPassword)
cat > app/keystore.properties <<'PROPS'
storeFile=/Users/you/dset-release.jks
storePassword=...
keyAlias=dset
keyPassword=...
PROPS
```

```bash
cd app && ./gradlew :webapp:assembleRelease
# app/webapp/build/outputs/apk/release/DSeT_BatteryTest_v0.2.apk
node ../tools/release/hygiene.mjs --require-apk       # fails if the release APK holds a test hook or the debug-only sit-up trace (ios/iphone-pwa/debug), or if there is no APK
```
Run the hygiene command on every release APK before it is handed over: it is the proof that the debug trace is not in the release build.

### Only the approved key may use the official name

The file name `DSeT_BatteryTest_vX.Y.apk` is given **only** to a build signed with the approved release key. The approved key is
identified by the SHA-256 fingerprint of its certificate, kept in `app/release-cert.sha256` (the fingerprint is public, not a secret).
After the team creates the real keystore, record its fingerprint once and commit the file:

```bash
export BFA_KEYSTORE_FILE=... BFA_KEY_ALIAS=... BFA_KEYSTORE_PASSWORD=...
tools/release/print_cert_fingerprint.sh > app/release-cert.sha256     # the password is read from the environment, never printed
```

A release signed with any other key, and any release built while `release-cert.sha256` is missing, is named
`NOT-FOR-SUBMISSION_DSeT_BatteryTest_vX.Y.apk`, and the build says so at the end. A test-key APK therefore can never carry the
official name. Build the submission APK with `--no-configuration-cache`, as in the reproducibility section below.

`keystore.properties` and `*.jks` are ignored by git. `-PkeystoreProps=path` reads the properties from another file. Without any
keystore, or with a keystore file that does not exist, the build fails in the first task (`checkReleaseSigning`), before R8 or lint run.

Check it:

```bash
$ANDROID_HOME/build-tools/<version>/apksigner verify --verbose app/webapp/build/outputs/apk/release/*.apk
$ANDROID_HOME/build-tools/<version>/aapt2 dump badging app/webapp/build/outputs/apk/release/*.apk | head
```

The debug APK is `DSeT_BatteryTest_v0.2.0-debug.apk`. It is signed with the Android debug key and is not for submission.

## Reproducing it (ruling C57)

The release build is deterministic. Two clean builds with every cache turned off gave byte-identical APKs:

```bash
./gradlew clean :webapp:assembleRelease --no-build-cache --no-configuration-cache --rerun-tasks
shasum -a 256 app/webapp/build/outputs/apk/release/*.apk
```

An evaluator who builds from the same commit with the same pose-AI files gets the same code and assets. The signature depends on
the key, so with a different keystore the signing block differs while every other part is identical; compare `unzip -v` of the two
APKs (CRC and name per entry). What makes it deterministic: pinned plugin versions in `build.gradle.kts`, the Gradle wrapper, and
`dependenciesInfo { includeInApk = false }`, because AGP otherwise embeds randomly encrypted dependency metadata.

## What the shell does

- Serves the page from `https://appassets.androidplatform.net/` out of `assets/www`, so the camera and IndexedDB work.
- Asks for the camera permission when the page asks for the camera. Only `CAMERA` and `INTERNET` are requested.
- Gives the page `window.AndroidBridge.print()` (system print screen, "Save as PDF" there) and `saveFile()` (to Downloads),
  because a WebView can do neither by itself.
- Keeps the screen on, keeps rotating from reloading the page, and walks the page's own history on the back button.

## Not verified

This was built and signed here but **not run on a phone or an emulator**: none is available on the build machine. Before relying
on it, install the APK on a real Android 10+ phone and run one attempt of each kind (a pose test, a timed test, the ball test), save
a PDF, and take the weight photo. The page itself has been tested in a desktop browser; the WebView shell code has only been compiled.

## iPhone

The iPhone build lives in `ios/webapp/` (the same web app in a `WKWebView`, with the pose-AI files inside the app); see
[`../ios/webapp/BUILD.md`](../ios/webapp/BUILD.md). It needs Xcode, which is not on this build machine, so it is written but has not
been built or run. The web app also works on an iPhone added to the Home Screen from Safari.
