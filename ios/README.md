# AthleteIQ™ — iOS Battery Fitness Assessment (`ios/`)

The app itself is in [`../web/`](../web/MAP.md). This directory holds the iPhone shell (`webapp/`, built last, when a Mac with Xcode is available). The Android shell is `../app/webapp/`.

## Structure

- **[`webapp/`](./webapp/BUILD.md) — iPhone app (web view)**
   - The page of `web/` shown in a `WKWebView` from files inside the app, with the pose-AI files bundled, so it works with no
     network. Written for Xcode (generated with XcodeGen); not yet built or run: see [`webapp/BUILD.md`](./webapp/BUILD.md).

## Working with no internet

The whole app, pose tests included, runs with no network. The MediaPipe runtime (`vendor/mediapipe/`) and the two pose models
(`models/`) are committed with their SHA-256 and are used from there; the page never fetches anything from the internet
(a Content Security Policy forbids it), and a missing or altered model stops the pose tests with a message. The service
worker (`sw.js`) keeps the app and those files on the phone, so a Home Screen app works offline after its first visit.

Two things to know:

- Service workers only run over HTTPS (or `localhost`) with a certificate the browser trusts. A plain self-signed
  certificate lets the camera work after "visit this website", but the phone will not register the service worker, so
  the app cannot work offline. Fix it once with a local certificate authority:

  ```bash
  bash tools/iphone/make_trusted_cert.sh      # re-run if the Mac's Wi-Fi address changes
  ```

  AirDrop `tools/iphone/.certs/sai_local_ca.crt` to the iPhone, install it (Settings › General › VPN & Device
  Management), and turn it on under Settings › General › About › Certificate Trust Settings. The authority only covers
  private network addresses and `localhost`, so it cannot vouch for any public website. Its key stays in the git-ignored
  `.certs/` folder; do not share it. Alternatively, host the folder (with `vendor/`) on an HTTPS site with a valid
  certificate. The home screen shows "Works offline" only when the app and models are cached.
- A Home Screen app keeps its own storage, separate from Safari. Athletes and results entered in a Safari tab do not
  appear in the Home Screen app, so use one or the other for a session.
- Reading a written height from a wall photo (OCR) was removed, because it needed the internet. The coach types the mark's height.

## Syncing to the server

The Login screen and the report-cards screen have a **Server sync** card. Enter the address of the sync service
([`backend/`](../backend/README.md)) and the device key, tap **Test connection**, then **Sync now**.

- What is sent: athletes with a signed consent (and the signature image), their attempts and the rule audit. An athlete
  without a signed consent is never sent. Repeating a sync is safe.
- Videos and the scale photo are sent only if **Also upload attempt videos and the scale photo** is ticked. It is off by
  default because the consent text says videos stay on the phone; turn it on only for a server run by SAI or NeGD, and update
  the consent wording if uploads are meant to happen.
- A page served over `https://` cannot send to an `http://` server, so put the service behind HTTPS.

## How to Test on Your Apple iPhone Right Now

From the repository root (on branch `sai`):

```bash
python3 tools/iphone/serve_iphone.py
```

Then on your iPhone (connected to the same Wi-Fi as your Mac):
1. Open **Safari** and visit **`https://192.168.1.103:8443`** (or the Wi-Fi IP printed in the terminal).
2. On first load, tap **Show Details → visit this website** to trust the local development certificate so iOS Safari allows live camera capture.
3. Optional: Tap **Share → Add to Home Screen** in Safari to launch it as a full-screen standalone iOS app on your iPhone.
