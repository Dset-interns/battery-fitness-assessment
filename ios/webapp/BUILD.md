# Building the iPhone app

The iPhone app is the same web app that runs in the browsers and in the Android app (`web/`), shown in a `WKWebView`
from files inside the app. The pose-AI runtime and models are in the app bundle, so the whole battery works with no network. It
mirrors the Android module `app/webapp`.

**Status:** the project is written but has not yet been run on an iPhone. The camera, the signing of results, printing and the
share sheet are not tested on a device.

## Quick way: build it and send it back

For someone with a Mac who builds the app for a person with an iPhone and no Mac. No Apple account is needed for this.

1. Install Xcode 16 or later and open it once. Install XcodeGen: `brew install xcodegen`.
2. Get the branch and build:

   ```bash
   git clone -b iphone-build https://github.com/Dset-interns/battery-fitness-assessment.git
   cd battery-fitness-assessment
   bash ios/webapp/build-iphone.sh
   ```

3. Send back the file `ios/webapp/build/BatteryFitness-unsigned.ipa`. If the build stops, send the last 30 lines instead.

GitHub runs the same build on each push to `iphone-build` (`.github/workflows/iphone-build.yml`): Actions, the newest
"iPhone build", Artifacts.

**Putting the file on the iPhone, from Windows:** an unsigned app must be signed while it is installed. Sideloadly does that
with a free Apple ID (use a spare one, because the program asks for its password): connect the iPhone by cable, choose the
`.ipa`, enter the Apple ID, press Start. On the phone: Settings, General, VPN & Device Management, trust the developer; and
Settings, Privacy & Security, Developer Mode on. It runs for 7 days, then install it again over the old one. Sync first:
removing the app removes its results.

## Needs

- A Mac with Xcode 16 or later (iOS 15.4 or later on the phone)
- [XcodeGen](https://github.com/yonaskolb/XcodeGen): `brew install xcodegen`
- An Apple ID. A free one signs a build that runs on your own phone for 7 days; a paid Apple Developer account is needed for
  TestFlight, a longer-lived install, or the App Store

## Build and run from Xcode, with the iPhone on the Mac

```bash
# The pose models and the runtime are committed (web/models and vendor); nothing to download.
cd ios/webapp
xcodegen                                   # writes BatteryFitness.xcodeproj from project.yml
open BatteryFitness.xcodeproj
```

In Xcode: select the **BatteryFitness** target, **Signing & Capabilities**, choose your Team (the bundle id is
`com.batteryfitness.app`; change it if Apple says it is taken). Plug in the iPhone, trust the Mac on the phone, turn on
**Settings, Privacy & Security, Developer Mode**, pick the phone at the top and press Run. The first launch asks for the camera.
On a free account, open **Settings, General, VPN & Device Management** on the phone and trust the developer once.

The build copies the web app in with `scripts/copy-web.sh` and stops with a message if the pose files are missing.

## How it works

- `LocalServer.swift` serves the bundled `www` folder on `http://localhost:47651`, on the loopback interface only. A web view
  gives a page the camera and IndexedDB only on a secure origin, and `localhost` is one; a file URL or a custom scheme is not.
  The port is fixed because stored data belongs to the origin, port included.
- `WebViewController.swift` holds the web view. It grants the camera to the page's own origin, keeps the screen awake, sends any
  other link to Safari, and offers the page `window.NativeBridge` with calls the Android app also has: `print()` (the system print
  screen; choose Save to Files or share), `saveFile(name, mime, base64)` (the share sheet) and `setEdges` (status bar text).
- `DeclarationSigner.swift` signs each attempt with a key in the Secure Enclave, with the answers of
  `docs/development/BRIDGE_SIGNING.md`. The page needs them at once, so it asks through `window.prompt`, which the app answers
  without showing anything.
- The page checks for the bridge; if it exists the app reports "Works offline" and skips the service worker.

## Check on a phone before relying on it

1. Camera: run one attempt of a pose test, a timed test and the ball test; confirm the preview shows and a clip is recorded.
2. Print: open a report, **Download PDF**, and check the print preview is the A4 report page and not the app screen. If it shows the
   app screen, the report needs to be rendered to a PDF with `WKWebView.createPDF` instead.
3. Save: open a stored video or the scale photo and check the share sheet offers Save to Files.
4. Landscape and the home indicator on a recent iPhone: the page lays out its own safe areas.
5. **Storage.** The athletes and results live in the web view's storage. iOS may clear script-written storage of a web site that
   has not been used for seven days; whether that applies to this app's local origin has not been tested. Until it is, sync results
   to the server after each session and do not keep unsynced data on the phone for weeks.
6. Leave the app in the background for several minutes, return, and check the page is still there (the app restarts its server if
   iOS took the socket away).
7. Signing: after an attempt, the result must not say that it is unsigned; then sync it and check the server accepts it.
8. The tilt reading, and the location question for an athlete who agreed to it.
9. Speed and heat: pose tests keep up, the ball throw and the sprint reach 60 pictures a second, the phone survives the 800 m.

## Not done

- The lens values of the camera (`cameraLenses`), so the broad jump uses a typical lens, and the encrypted storage key.
- Accuracy on an iPhone has not been measured for any test.

- No `.xcodeproj` is committed; it is generated, and `xcodegen` is the only supported way to make it.
- No TestFlight or App Store submission, no distribution signing. Both need a paid Apple Developer account and the programme's
  decisions on who publishes the app.
- The app icon is the SAI logo scaled up from a 235 × 160 px file, so it is soft. Replace
  `Resources/Assets.xcassets/AppIcon.appiconset/icon-1024.png` with a 1024 × 1024 px file from SAI before any release.
