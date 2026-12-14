# Seeing changes while you edit

The app is plain files (no build step), so a small server is enough.

```
npm run dev
```

- `http://localhost:8080` is the app. The camera works on `localhost`.
- `http://localhost:8080/__dev/` shows the app in a phone-sized frame (phone, small Android, tablet).
- Saving any file under `ios/iphone-pwa` reloads the open page by itself.
- Other port: `DEV_PORT=8090 npm run dev`.

What the dev server does differently from the real app:

- It sends no-cache headers, so a refresh always shows the latest file.
- It answers `/sw.js` with a stand-in that clears the caches and removes itself, so the offline cache never shows an old version. Offline behaviour has to be checked on a real build (`npm run e2e`, or the APK).
- It is a development tool only. It is not in the APK and not in the release files.

## On a phone

- USB: `adb reverse tcp:8080 tcp:8080`, then open `http://localhost:8080` in the phone's Chrome. The camera is allowed on `localhost`.
- Wi-Fi: a phone camera needs HTTPS (or `localhost`), so use `ios/iphone-pwa/serve_iphone.py` for that.
- The installed APK has its own copy of the files. It changes only when you rebuild and reinstall.
