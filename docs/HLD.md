# High-level design

## What it is

An app for the assessor that records the ten SAI battery tests on a phone. Each test is measured from video on the phone,
the result and the evidence are kept on the phone, and results go to a programme server after the video has been processed.
It works with no network once installed.

## Components

```
 Assessor's phone (Android app, or the web app in Safari / Chrome)             Programme server
 ┌─────────────────────────────────────────────────────────────┐              ┌──────────────────────────────┐
 │ Web app (ios/iphone-pwa/index.html, one file)                │              │ Sync service (backend/)       │
 │  screens: opening, login, register, consent, setup, session, │              │  POST /v1/sync   idempotent   │
 │           test, capture, report, roster                      │   HTTPS      │  POST /v1/media               │
 │  measurement: pose model (5 tests) + video motion (5 tests)  │ ───────────▶ │  identified zone  (admin)     │
 │  evidence: video per attempt, scale photo, consent signature │  results,    │  de-identification gateway    │
 │  storage: localStorage (records) + IndexedDB (media)         │  consent,    │  de-identified zone (export)  │
 │  offline: service worker (browser) / bundled assets (APK)    │  optional    │  PostgreSQL + media store     │
 └─────────────────────────────────────────────────────────────┘  media       └──────────────────────────────┘
        Android APK = the same page in a WebView shell (app/webapp), signed, reproducible
```

## Data flow for one athlete

1. **Register** (name, age, gender, school, programme ID, optional parental height). Age is fixed at registration.
2. **Consent**: the athlete, or a parent or guardian for under-18s, ticks the statements and signs on screen. No consent, no assessment.
3. **Session**: coach or individual mode, by test or by athlete, a roster of consented athletes.
4. **Each test**: the assessor confirms the declaration, sets up the scene if needed (taps lines), and records. The attempt is
   analysed on the phone, the result and a rule audit are stored with the video. Height and weight can also be typed in; no other test can.
5. **Report**: one A4 page per athlete (results, confidence, attempts, rule audit, BMI, consent, signatures) and a roster page; saved as PDF.
6. **Sync** (optional, when a server is configured): athletes with a signed consent, their attempts and the declaration. Videos
   and the scale photo are uploaded only if the assessor turns that on.

## Measurement

| Test | Method | Needs |
|---|---|---|
| 1 Height | Pose model with segmentation, pixel-to-cm from a wall reference | Wall reference, athlete against the wall |
| 2 Weight | Typed from the scale, with a photo of the display | The scale |
| 3 Sit & Reach | Pose model: fingertip against the heel line, 23 cm tape zero | Tape on the floor, side view |
| 4 Vertical jump | Pose model: fingertip at standing reach and at the top of the jump | Wall scale, side on |
| 5 Broad jump | Pose model: take-off line to back of the heels | Floor tape, side view |
| 6 Ball throw | Video: background model, ball flight, first ground contact against a marker of known distance | Stand or steady hands, tape, marker |
| 7 30 m run | Video motion: first movement to torso at the finish line | Stand or steady hands, two lines 30 m apart |
| 8 Shuttle | Video motion: four lengths, torso over the start line at the end | Stand or steady hands, two lines 10 m apart |
| 9 Sit-ups | Pose model: state machine with the three handbook fouls | Side view |
| 10 Endurance | Video motion: lap crossings of one line | Stand or steady hands, a 400 m or 200 m loop |

Every result carries a confidence band (green, amber, red) and a reason. A rejected attempt is shown as rejected with why;
it is never turned into zero.

## Two data zones

Identified data (name, school, ID, signed consent, every attempt, media) and de-identified data (a pseudonym, age band, gender,
month, best results) live in separate tables with separate API scopes. The gateway writes the second from the first on every
sync. See [DATA_PROTECTION.md](DATA_PROTECTION.md) and [`../backend/README.md`](../backend/README.md).

## Offline

- Browser: a service worker keeps the page and the pose runtime and models on the phone after one online visit. It needs HTTPS
  with a certificate the browser trusts.
- Android APK: the page and the pose files are inside the APK.
- Video never needs the network. Only sync does.

## Security and privacy decisions

- No athlete video is sent anywhere unless the assessor ticks the upload option; consent wording says videos stay on the phone.
- API keys are scoped (device, export, admin). The server refuses to start serving until keys and the pseudonym secret are set.
- The pseudonym secret is separate from the database and must not change once data exists.
- No Google Play Services; the Android build requests only camera and internet.

## Known limits of the design

- The video methods assume one athlete in view and a clear scene. A phone held in the hand is allowed: its movement is measured and removed, and a result taken that way is rated amber (see LLD).
- The shuttle result is always amber: a hand touching the line cannot be seen from video.
- The 10,000-user target is a design aim, not a measurement; see [VALIDATION.md](VALIDATION.md).

---

# Skeleton to fill (2 Dec)

The sections above describe the system as built for the first round. The final HLD (8 to 15 pages, `docs/DOCUMENT_SCHEDULE.md`) grows from them as each block finishes. Each heading below says what goes in it and when it can be written.

## 1. Purpose, scope and the rules we are held to
The programme, the ten tests, the sources of truth in order (rulings C01 to C59, KHOJ handbook, Concept Note, FSR), what is out of scope. *(draft 9 Dec)*

## 2. Context and architecture diagram
Phone app (Android WebView shell, offline web app), programme server, the two data zones, external systems (APAAR, Aadhaar e-KYC, NSRS, Khelo India Portal: design level only). *(draft 9 Dec)*

## 3. Offline-first operation
All ten tests, recording, measurement, report card and PDF with no network; what the service worker caches; checksums of the pose runtime and models verified before use. *(text exists above; update after block C)*

## 4. AI approach per test
Which tests use the pose model and which use classical video analysis, and why; the hybrid torso finish for the timed runs; confidence bands and what lowers them (phone limits, video quality, scale reference). *(draft 9 Dec; after the pilot results 8 Dec)*

## 5. Data model and the two zones

**On the phone.** One record per athlete (the athlete and all that athlete's results) and a small settings record, in the phone's IndexedDB, so that at least 500 athletes fit (a single localStorage string cannot: about 5 million characters) and a crash loses at most the change in flight: each write is atomic, athlete records are written before the settings, and a withdrawn athlete is entered as a tombstone before anything is deleted, so a crash cannot bring the athlete back. Each recording is one record: a journal, one-second pieces while recording, then the whole video, written and read back **before** the result is counted. Results are stored as structured data (value, unit, band, reason codes, rule ids), translated to English or Hindi only when shown. *(State store and recording store built and tested; wiring of the state store into the page: 3 Dec; the 500-athlete budget test: 3 Dec.)*

**On the server.** Two zones. The *identified* zone holds the athlete, the signed consent, every attempt (with its structured reasons and the verdict on its declaration), the media index, the device registry (per-device tokens, hashed; the signing public key each phone registered). The *de-identified* zone holds a pseudonym, an age band and the results; the export endpoints read only that zone. Withdrawal of consent erases the athlete everywhere. Migrations are managed with Alembic.


## 6. Integrity: signed declarations

Each recording carries a declaration: a small JSON document in a canonical form that names the athlete, test and attempt, says that the athlete (or parent or guardian of a minor) and the assessor confirmed the recording is live and unedited, and contains the SHA-256 and size of the video and either the hash of the location file or the reason there is none. The phone asks the **Android Keystore** to sign these exact bytes (ECDSA P-256, a key that never leaves the Keystore, StrongBox when the phone has it), checks the answer itself (a signature that does not verify is refused) and stores it with the attempt; with no Keystore (a plain browser) the attempt is marked **unsigned** with the reason and is never sent as signed. The server holds the public key each phone registered (the first registration is pinned; replacing it needs an admin) and verifies every declaration when the attempt arrives, storing the verdict. **A video is accepted only if its declaration verified and names exactly its hash and size**; at the end of the upload the server recomputes both from the bytes it holds. Location is optional and only with the person's own consent; without it the phone is never asked for its position. Stored files are sealed with AES-256-GCM (a fresh nonce per file, the record's key as authenticated data) under a data key wrapped by a Keystore key. *(Signing, verification, upload checks and sealing: built and tested; the Kotlin Keystore code: drafted, JVM-tested, to be run on the Narzo; wiring of the sealing into the page: block C step 5.)*


## 7. Sync and the production architecture

**Upload set (ruling C42):** the video of the best attempt of each of the nine camera tests (at most nine) and one photo per athlete; no override. **Queue:** an item is added once; failures are retried with exponential backoff and jitter, the server's Retry-After is honoured (capped at an hour), a request the server rejects for its content is parked for a hand retry, and when the network returns the items that were waiting for it are tried within seconds (target: a sync within 30 s). **Resumable, chunked upload with byte ranges:** the phone starts an upload, sends the bytes in order, resumes from the server's offset after any break, and may delete its local video **only** on the server's confirmation of the same SHA-256 and size that the signed declaration carries. **Corrections append** and keep the audit trail; synced results are not overwritten. **Production:** stateless API, PostgreSQL, per-device tokens and scoped keys, a plan for 10,000 or more concurrent sessions and a load test of the 500 ms response target. *(Queue rules, uploader and the server side built and tested together, phone code against the real backend; the page's sender and trigger: next; the load test: block D.)*


## 8. Security and privacy decisions
Least privilege (camera and internet only), no cleartext, no backup, no video to any commercial cloud, the release-hygiene checks. *(text exists; 9 Dec)*

## 9. Quality: testing and validation
Unit, property, synthetic, end-to-end and device tests; coverage gates; the validation study and where its results are. *(9 Dec; numbers 12 Dec)*

## 10. Known limits and risks
Taken from Known_Issues.md. *(continuous; final 15 Dec)*
