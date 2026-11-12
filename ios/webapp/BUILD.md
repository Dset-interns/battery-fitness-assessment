# Building the iPhone app

The iPhone app is the same web app that runs in the browsers and in the Android app (`ios/iphone-pwa/`), shown in a `WKWebView`
from files inside the app. The pose-AI runtime and models are in the app bundle, so the whole battery works with no network. It
mirrors the Android module `app/webapp`.

**Status: written, not built.** The Mac this was written on has only the Command Line Tools, so the Xcode project has not been
generated, compiled or run, and no iPhone or simulator was available. What was checked: the local web server was compiled and
tested on macOS, the copy script was run, the project file parses, and the page was tested against that server with the bridge in
place (print and save reach the bridge; the page reports "Works offline"). What was not: `WebViewController.swift` and
`AppDelegate.swift` (they need the iOS SDK), the signing, the camera, the print screen and the share sheet on a device.

## Needs

- A Mac with Xcode 16 or later (iOS 15 or later on the phone)
- [XcodeGen](https://github.com/yonaskolb/XcodeGen): `brew install xcodegen`
- Python 3, for the one download below
- An Apple ID. A free one signs a build that runs on your own phone for 7 days; a paid Apple Developer account is needed for
  TestFlight, a longer-lived install, or the App Store

## Build and run

```bash
python3 ios/iphone-pwa/fetch_vendor.py     # pose runtime and models, about 34 MB, not committed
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
  other link to Safari, and offers the page `window.NativeBridge` with the two calls the Android app also has:
  `print()` (the system print screen; choose Save to Files or share) and `saveFile(name, mime, base64)` (the share sheet).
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

## Not done

- No `.xcodeproj` is committed; it is generated, and `xcodegen` is the only supported way to make it.
- No TestFlight or App Store submission, no distribution signing. Both need a paid Apple Developer account and the programme's
  decisions on who publishes the app.
- The old Swift package in `../BatteryFitnessIOS/` predates the revised handbook and is not part of this app.
- The app icon is the SAI logo scaled up from a 235 × 160 px file, so it is soft. Replace
  `Resources/Assets.xcassets/AppIcon.appiconset/icon-1024.png` with a 1024 × 1024 px file from SAI before any release.
