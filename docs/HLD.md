# High-level design

AthleteIQ: an app that lets an assessor record the ten tests of the SAI battery on a phone, measures each from video on the phone, keeps
the result and its evidence on the phone, and sends results to a programme server. This document says what is built and what is
planned; the design at code level is in [LLD.md](LLD.md). A statement marked **planned** is not in the code, or is in the code but not
yet used by the app.

## 1. Purpose, scope and the rules we are held to

**Purpose.** Talent identification for the SAI Talent Hunt (KHOJ): an assessor with an ordinary Android phone, no equipment beyond tape,
a marker, a scale and a wall, no network at the test site, and children as the athletes. The app must give a result for each of the ten
tests, say how far to trust it, keep the evidence, and put the results on a server later.

**The ten tests:** Height, Weight, Sit & Reach, Standing Vertical Jump, Standing Broad Jump, Medicine Ball Throw, 30 m Run, 4 x 10 m
Shuttle Run, Sit-ups, 800 m Endurance Run. Nine are recorded on camera; Weight is typed from the scale with a photo of its display.

**Sources of truth, in this order where they conflict:**

1. The Hackathon Conflict Rulings (C01 to C59).
2. The SAI "Talent Hunt, KHOJ, October 2026" handbook (SAI's guidance of 4 Nov says it must be followed).
3. The Final Submission Requirements (FSR) and the Concept Note v3.0.

Where the sources disagree, the rule sits behind one protocol profile switch (`ios/iphone-pwa/src/protocol/profiles.js`, default
`KHOJ_2026`); no other file hard-codes a sit-up window, an endurance distance, a ball weight or an attempt count. The questions put to the
organisers are in [ORGANISER_QUESTIONS.md](ORGANISER_QUESTIONS.md). Every requirement is a row of
[REQUIREMENTS_MATRIX.md](REQUIREMENTS_MATRIX.md) with its status, code and tests.

**Out of scope (design level only, nothing built):** integration with APAAR, Aadhaar e-KYC, the NSRS and the Khelo India Portal. The app
stores an ID number and its type (`LOCAL`, `APAAR`, `AADHAAR`, `NSRS`) as text and uses it only to make a stable pseudonym; it calls none of
those services. Also out of scope: an iPhone build (deferred until a Mac with Xcode exists), a hosted production server, live login
accounts for assessors (the rulings ask for none), and dashboards.

**Two rules that shape everything.** No video or photo of a person is sent to any commercial cloud or AI service; every measurement is
made on the phone. And nothing is invented: a result carries a confidence band and a reason, a rejected attempt is shown as rejected with
its reason and never turned into zero, and accuracy figures are reported only when measured.

## 2. Context and architecture

```mermaid
flowchart LR
  subgraph Phone["Assessor's phone: Android app (WebView shell), or the web app in a browser"]
    UI["Web app: screens and capture loop (index.html)"]
    MOD["Pure modules: measure, protocol, integrity, sync (src/)"]
    POSE["Pose model and runtime (bundled, SHA-256 checked)"]
    STORE[("IndexedDB: videos, photo, signature. localStorage: records")]
    KS["Android Keystore (signing key) through AndroidBridge"]
    UI --> MOD
    UI --> POSE
    UI --> STORE
    UI -- "sign declaration" --> KS
  end
  subgraph Server["Programme server (backend/, FastAPI)"]
    API["API: sync, uploads, export, admin"]
    GW["De-identification gateway"]
    DBI[("PostgreSQL: identified zone")]
    DBD[("PostgreSQL: de-identified zone")]
    MEDIA[("Media volume")]
    API --> DBI
    API --> GW --> DBD
    API --> MEDIA
  end
  UI -- "HTTPS: results, consent, declarations; optional media" --> API
  EXPORT["Programme analysts (export scope)"] -- "read" --> DBD
  ADMIN["Administrator (admin scope)"] -- "identity, withdrawal, tokens" --> API
```

**Phone side.** The app is one web page with ES modules (`ios/iphone-pwa/`), run in the Android WebView shell (`app/webapp`, Kotlin) or in a
browser. The shell serves the page and the pose files from the APK, forwards the camera and location permission and the file chooser, and
exposes the bridge for printing, saving files and the Keystore. The pose runtime and models are inside the APK (or cached by the service
worker in a browser). The phone asks only for the camera, the internet and, optionally, the fine location, and forbids backup and cleartext
traffic.

**Server side.** A stateless FastAPI service (`backend/`) over PostgreSQL, with the media in a volume. It has two data zones (section 5),
per-device credentials (section 6) and a resumable upload (section 7). The deployment files (`backend/Dockerfile`,
`backend/docker-compose.yml`) run it with PostgreSQL and a migration step. They are checked by tests as files, but **the stack has not been
started**: there is no Docker on the development machine.

**Data flow for one athlete.**

1. **Register**: name, age, gender, school, programme ID, optional parental height. Age is fixed at registration (ruling C30).
2. **Consent**: the athlete, or a parent or guardian for under-18s, ticks the statements and signs on the screen. No consent, no assessment.
3. **Session**: individual or coach mode, by test or by athlete, from the roster of consented athletes.
4. **Each test**: the assessor and the athlete confirm the declaration, set up the scene (tap lines or a reference) and record. The attempt
   is analysed on the phone; the video is stored and read back before the result is counted; the declaration is signed; the result and its
   audit are kept with the video. Height and weight can also be typed; no other test can.
5. **Report**: one A4 page per athlete (results, bands, attempts, rule audit, BMI, consent, signatures) and a roster page, saved as PDF.
6. **Sync** (when a server is set up): athletes with a signed consent, their attempts and declarations. Videos and the scale photo go only if
   the assessor turns that on.

**Key design decisions.** Each has a reason; the last column says where it is written down in more detail.

| Decision | Why | Where |
|---|---|---|
| Measure on the phone, send results afterwards | rulings C29 and the privacy rule: no video to a cloud, and the test site has no network | [DATA_PROTECTION.md](DATA_PROTECTION.md) |
| One web page with plain ES modules, no framework and no build step, run in a thin Android WebView shell | the same code runs in the Android app and in a browser, and the page itself has no build step (the APK is built reproducibly, ruling C57) | [TECHNICAL.md](TECHNICAL.md), `app/BUILD.md` |
| Pose runtime and models bundled and checksum-checked; no network fallback | offline requirement (Concept Note 7.1 and 7.3); an altered model must stop the test, not change a result | section 3 |
| No Google Play Services, no AGPL-licensed model | the work is to be handed over with the intellectual property vested in SAI; MediaPipe and the pose models are Apache 2.0 | [TECHNICAL.md](TECHNICAL.md) |
| Rules that differ between the handbook and the Concept Note sit behind one profile switch | the sources conflict and the organisers may choose either; changing one line changes the rules | section 1 |
| Measurement rules are pure modules and the page only wires them (most of them: the four pose evaluators, the ball analyser and the scorer are still inside `index.html`, to be moved) | every rule can be tested on synthetic data with no camera, and a rule is written once | [LLD.md](LLD.md) section A |
| The video is stored and read back before a result is counted | no video, no result: a result with no evidence is not shown as a result | [LLD.md](LLD.md) section D |
| Structured results, translated only when shown: **built** (job structured-results, merged 3 Dec; `resultSchema` 2: reasons, method and audit as codes with parameters, text made when shown, older results migrated at start, KI-007 and KI-009) | a stored result must read the same in either language and be comparable; text stored in one language is a known defect (KI-007) | `docs/reviews/structured-results` |
| A signed declaration binds each video to its metadata | one signature covers the video's hash and the confirmations, so changing either breaks it | section 6 |
| Two data zones joined only by a keyed pseudonym | analysts need results, not identities; one person on two phones must still be one subject | section 5 |
| A stateless service over PostgreSQL, with schema changes only through migrations | scale by adding replicas; a schema change is a reviewed step, never a side effect of a deployment | section 7, [LLD.md](LLD.md) section H |

**Dependencies and licences.** The runtime dependencies are MediaPipe Tasks Vision and the two pose models (Apache 2.0) on the phone, and FastAPI,
Pydantic, SQLAlchemy, Alembic and Uvicorn on the server (MIT or BSD). The PostgreSQL driver, psycopg 3, is **LGPL-3.0** (used as a dynamically linked library, unmodified); the cryptography package is Apache 2.0 or BSD. A hand-over that vests the intellectual property in SAI should list each licence; the full list is the planned `DEPENDENCIES.md`. The web app has no npm runtime dependency (the npm
packages are test and build tools and do not ship). The full list with versions is to be written as `DEPENDENCIES.md` (planned: it does not exist yet).

## 3. Offline-first operation

All ten tests, the recording, the measurement, the report card and the PDF work with no network. Only the sync needs one.

- **Android app:** the page, the pose runtime and both pose models are inside the APK; the shell answers the page's requests from its assets.
- **Browser:** a service worker (`ios/iphone-pwa/sw.js`) caches the page shell (network first, so a new version appears when online), the
  modules and the pose files (cache first). It needs HTTPS or localhost with a certificate the browser trusts, which is one reason the Android
  app is the shipping build. `tests/project/build_files.test.js` fails when a module the page imports is missing from the cache list.
- **Checksums:** each pose model is checked against its pinned SHA-256 and size (`src/models/manifest.js`, generated from
  `models/SHA256SUMS`; `src/models/verify.js: fetchVerified`) before it is used. A missing or altered file stops the pose tests with a message
  in both languages; there is no fallback to a remote copy. The page's Content Security Policy allows its own files and `https:` connections
  only.
- **Evidence:** `npm run evidence:offline` and `docs/test-evidence/OFFLINE-001.md` record the offline check, and the release-hygiene checks
  (`npm run hygiene`) fail if shipped web code makes a request to a remote address.
- **Video never needs the network.** Recording, storage, hashing and signing are all local; the queue that would carry results out is
  described in section 7.

## 4. AI approach per test

Two families, chosen by what has to be measured. A **pose model** (MediaPipe Pose Landmarker: the full model with lite and CPU fallbacks, up
to two people, segmentation masks) is used where the measurement is a body position or an angle: a head top against a wall, a fingertip against
a heel line or a wall mark, a take-off and a landing, the angles of a sit-up. **Classical video analysis** is used where the measurement is a time
or a landing point at 10 to 30 metres or more, where a pose model is unreliable and slow on a mid-range phone: frame differencing and a motion
centre for the runs, a background model and a blob track for the ball.

| Test | Method | Needs |
|---|---|---|
| 1 Height | Pose model with segmentation: pixel-to-cm from a wall reference (sticky note, photo or taps), head top from the mask | wall reference, athlete against the wall |
| 2 Weight | Typed from the scale, with a photo of the display | the scale |
| 3 Sit & Reach | Still pictures after the recording: the size from the athlete's height and the phone's tilt, the heels and the fingertips from the outline of the skin, 23 cm at the heel line | none; the phone in front of the feet, about 1 m high, 2.5 m away |
| 4 Vertical jump | Pose model: fingertip at standing reach and at the top of the jump | wall scale, side on |
| 5 Broad jump | Pose model: take-off line to the back of the heels, cross-checked by body travel | floor tape, side view |
| 6 Ball throw | Video: background model, ball flight, first ground contact against a marker of known distance | stand or steady hands, tape, marker |
| 7 30 m run | Video motion: first movement to the torso at the finish line | stand or steady hands, two lines 30 m apart |
| 8 Shuttle | Video motion: four lengths with three turns, torso over the start line at the end | stand or steady hands, two lines 10 m apart |
| 9 Sit-ups | Pose model: one state machine with the three handbook fouls, counted live and at the end | side view, a partner holds the feet |
| 10 Endurance | Video motion: crossings of one line, two laps of 400 m or four of 200 m | stand or steady hands, a loop |

**The hybrid torso finish.** The handbook and ruling C48 stop the clock when the **torso** crosses the line, not the fastest-moving limb. The
motion analyser finds the crossing approximately and cheaply; the pose model is then run only in a window of half a second either side of it, and
the torso midpoint, interpolated between two frames, gives the time. If the pose cannot be read there, or disagrees with the motion by more than
650 ms, the motion time stands and the result is amber with the reason.

**Confidence bands and what lowers them.** Every result is green, amber or red, with a reason. Green means measured against a reference in the
picture with nothing flagged; amber means an estimate or a stated limit; red means rejected. A green result is capped at amber for: no or stale
scale reference; a phone that was moved or hand-held (a hand-held phone is allowed, and its movement is measured and removed); a video between 27
and 29 fps; a frame rate the analysis really saw below the test's minimum; a CPU-only phone on a jump; a clip shorter than the test's minimum;
and test-specific reasons (uneven laps, a ball landing beyond the marker, a knee angle over 90 degrees in sit-ups). The shuttle is always amber,
because a hand touching the line cannot be seen from video. The bands are engineering judgements, not statistical intervals
([MODEL_CARDS.md](MODEL_CARDS.md)). **No accuracy figure has been measured on real athletes yet** (section 9).

## 5. Data model and the two zones

**On the phone.** Today the records (athletes, consents, results, session, settings) are one JSON string in `localStorage`, and the media are
one record each in IndexedDB. Each recording is a journal, one-second pieces while recording, then the whole video, written and **read back before
the result is counted**; a crash loses at most the last second, and `recover` puts every unfinished recording right at the next start. Results
are stored as structured data (job structured-results, merged 3 Dec; `resultSchema` 2): value, unit, band, reason codes and parameters, translated to English or Hindi
only when shown (see `docs/reviews/structured-results`, KI-007 fixed, KI-009 for the migration). **Planned:** the state store (`src/storage/stateStore.js`: one IndexedDB record per
athlete, atomic writes, tombstones for withdrawn athletes, so that at least 500 athletes fit and a crash can neither lose nor resurrect one) is
built and tested but not yet used by the page. A single `localStorage` string holds about 5 million characters, which does not reach 500 athletes
with their attempts.

**On the server.** Two zones. The *identified* zone holds the athlete, the signed consent, every attempt (with its reasons and the verdict on its
declaration), the results, the media index, the resumable uploads and the device registry (per-device tokens, stored only as a hash, and the
signing public key each phone registered). The *de-identified* zone holds a pseudonym, an age band, gender, the assessment month and the best result
per test; the export endpoints read only that zone. The pseudonym is an HMAC of a stable identifier under a secret that is not in the database, so
one person on two phones is one subject. Withdrawal of consent erases the athlete everywhere. On PostgreSQL the schema is created by Alembic
migrations. The tables, keys and indexes are in [LLD.md](LLD.md) section H (with an ER diagram that a test keeps equal to the models) and in
[DB_Schema.sql](DB_Schema.sql).

## 6. Integrity: signed declarations

Each recording carries a **declaration**: a small JSON document in a canonical form that names the athlete, test and attempt, says that the
athlete (or the parent or guardian of a minor) and the assessor confirmed the recording is live and unedited, and contains the SHA-256 and size
of the video and either the hash of the location file or the reason there is none. The phone asks the **Android Keystore** to sign these exact
bytes (ECDSA P-256, a key that never leaves the Keystore, StrongBox when the phone has it), checks the answer itself (a signature that does not
verify is refused) and stores it with the attempt. With no Keystore (a plain browser) the attempt is marked **unsigned** with the reason and is
never queued as signed.

The server holds the public key each phone registered (the first registration is pinned; replacing it needs an admin) and verifies every
declaration when the attempt arrives, storing the verdict. **The resumable upload accepts a video only if its declaration verified and names
exactly its hash and size**, and at the end of the upload the server recomputes both from the bytes it holds. Location is optional and only with
the person's own consent; without it the phone is never asked for its position. Stored files would be sealed with AES-256-GCM under a data key
wrapped by a Keystore key.

**Status.** Signing, verification, the upload checks and the sealing module are built and tested. The Kotlin Keystore code is written and unit
tested on a JVM but **has not been run on a phone**. The page registers the phone's key and sends the signed declaration with the sync, and uploads videos only through the strict, resumable path (not yet
run with the real Keystore on a phone). **Planned:** the sealing and the wrapped-key bridge methods are neither wired nor built, so nothing is encrypted on the
phone today. The details and the gaps are in [LLD.md](LLD.md) sections E and J.

## 7. Sync and the production architecture

**Upload set (ruling C42):** the video of the best attempt of each of the nine camera tests (at most nine) and one photo per athlete; no override.

**Queue (built, not yet used by the page).** An item is added once. Failures are retried with exponential backoff and jitter (2 s, doubling,
capped at 15 minutes); the server's `Retry-After` is honoured (capped at an hour); a request rejected for its content is parked for a retry by
hand; and when the network returns, the items that were waiting for it are tried within about 16 s (target: a sync within 30 s; src/sync/schedule.js, tested with a fake clock).

**Resumable, chunked upload with byte ranges (built and tested against the real backend).** The phone starts an upload, sends the bytes in order,
resumes from the server's offset after any break, and may delete its local video **only** on the server's confirmation of the same SHA-256 and size
that the signed declaration carries. **Corrections that append and keep the audit trail are not built:** a repeated sync is idempotent, but a
corrected value for the same attempt id replaces the stored one.

**What the page does today.** It syncs by itself in the background: when the phone comes back online, every 30 s while something is unsent, a few
seconds after a result is saved, and on "Sync now" (never on the camera screen). It sends the signing key, then the athletes that changed (50 to a
request) with each attempt's signed declaration, then, if the media option is ticked, the video of the counted attempt of each test and the weight
photo through the resumable upload. A failure is retried with backoff and shown as "waiting" or "could not be sent"; the queue survives a restart. If the
assessor chose it, a video is deleted from the phone after the server confirms the same hash and size; removing an athlete queues the withdrawal on the
server. Built and tested against the real backend; **never run on a phone**.

**Production architecture (planned beyond the compose stack).** The service keeps no state of its own: all state is in PostgreSQL and the media
volume. To scale, run more replicas of the container behind a load balancer that terminates TLS; put PgBouncer in front of PostgreSQL (each
container runs two workers, each with a connection pool of 10 plus 20 overflow); keep media in object storage instead of a volume; and give each
data zone its own schema and database role. The targets are **10,000 or more concurrent sessions and a response under 500 ms. Neither is
measured.** The only load runs so far were on SQLite, which allows one writer at a time and is only a floor. The procedure for PostgreSQL (500
athletes in batches, 50 concurrent phones) and an empty table for its results are in [`../backend/LOAD_TEST.md`](../backend/LOAD_TEST.md); the
load-test script exits non-zero when the sync p95 is over a budget (500 ms by default) or more than 0.1 percent of the sync requests fail (500 ms is the target of requirement U-SYNC.11; p95 and 0.1 percent are our own engineering choices, see TUNABLES.md). A claim about
10,000 sessions would need a run with that many phones, and none is planned beyond this design.

## 8. Security and privacy decisions

- **Least privilege.** The Android app asks for the camera, the internet and the optional fine location only; backup and cleartext traffic are
  off. `npm run hygiene` fails the build if the manifest asks for more, if a secret or key store is tracked, or if shipped web code makes a
  remote request.
- **No video to any commercial cloud.** Inference is on the phone. No video leaves it unless the assessor ticks the upload option, which is off by
  default, and then it goes to the programme's own server. The consent wording says videos stay on the phone.
- **Consent.** No consent, no assessment; under 18 needs a parent or guardian as the signer; the server refuses an athlete without a complete
  consent. The location and parental-height items are separate and optional.
- **Keys and credentials.** Shared scoped keys (`device`, `export`, `admin`) and per-device tokens bound to one device, stored only as a SHA-256 and
  revocable. The server refuses to serve sync until keys and the pseudonym secret are set. The pseudonym secret is separate from the database and
  must not change once data exists. No secret is baked into the container image, and compose has no default for any of them.
- **Two zones.** The export scope reads only de-identified data; identity needs the admin scope; withdrawal erases everywhere.
- **Container.** The image runs as a non-root user, has a health check, and keeps media in a volume (checked as files, not yet run).
- **What is not done.** Encryption of data on the phone (the sealing is not wired); TLS termination by a proxy and rate limiting in the stack (the service can serve HTTPS itself when given a certificate, and encrypts the identity number at rest; both tested, neither run on a deployed host) (to be done at
  the proxy); a retention period (SAI's to set; the default keeps data until purged); a data-protection impact assessment and a breach procedure
  (the programme's); certificate pinning. The threat model, with what is and is not defended, is in [LLD.md](LLD.md) section J, and the data
  inventory is in [DATA_PROTECTION.md](DATA_PROTECTION.md).

## 9. Quality: testing and validation

**Automated tests.** `npm run verify` runs all of them and must be green before any commit: lint; type-checking of the JavaScript (`tsc` over
JSDoc types) and of the Python (`mypy --strict`); the unit and property tests of the measurement, protocol, integrity, storage and sync modules
(Vitest, synthetic data only, with a coverage gate); the release-hygiene checks; the requirements-matrix check (a row is "Done" only if every test it
names exists and passes, or a manual check is recorded under `docs/test-evidence/`); and the backend tests (pytest, coverage gate 90 percent):
the API, declaration verification, the resumable upload, the migrations, the generated OpenAPI contract, the deployment files, the ER diagram
against the models, and the load-test reporting. End-to-end browser tests (`npm run e2e`) drive the real page with injected landmarks. No test uses
a video or photo of a person; real footage is analysed only by local scripts that print numbers.

**Device tests.** Smoke tests over adb on a test phone (`tools/adb/smoke.sh`, `tools/adb/webview_smoke.mjs`). The Keystore signing check described
in [BRIDGE_SIGNING.md](BRIDGE_SIGNING.md) is **planned**: the native side is new and has not been run on a phone.

**Validation, and where its results are.** The validation plan ([VALIDATION.md](VALIDATION.md)) calls for at least 50 subjects, reference
measurements taken at the same time (a stadiometer or tape, gates or a stopwatch, a second counter for sit-ups), a device matrix, four conditions,
and a report of the per-test mean error, standard deviation, minimum, maximum and n, with three failure cases and an honest assessment. **No
validation result exists yet.** The accuracy targets in `src/protocol/targets.js` are production goals, not results. When the pilot and the device
runs are done, their numbers go into the validation report, and no figure is quoted anywhere else before then.

## 10. Known limits and risks

Taken from [Known_Issues.md](Known_Issues.md) and the requirements matrix.

- **Not validated on real athletes.** The torso finish of the 30 m run and the shuttle has not been compared with a stopwatch or gates (KI-002);
  the video-quality thresholds are not checked on real phones (KI-003); every threshold is an engineering value ([TUNABLES.md](TUNABLES.md)), not
  a validated one.
- **The video methods assume one athlete in view and a clear scene.** A phone held in the hand is allowed and its movement is measured and removed,
  and the result is amber; only a shift is seen, not a turn or a zoom (KI-004). Two runners cannot be told apart by the motion methods. There is
  no brightness check: a dark or over-exposed video is caught only indirectly (no person found, no start found).
- **The shuttle result is always amber**: a hand touching the line cannot be seen from video. Leg times can be off by up to 0.13 s when the legs
  are very unequal (KI-001).
- **Hindi text is not checked by a native speaker** (KI-005). Stored results no longer hold text in one language (KI-007 is fixed by the structured-results rework); results made before it are migrated at start (KI-009).
- **Integrity gaps until the wiring is done.** The signed declaration is made on the phone but not yet sent or registered; nothing is encrypted on
  the phone; the Keystore code has not run on a phone; the legacy media upload does not check a declaration or the token's device binding. These
  are in [LLD.md](LLD.md) sections E and J.
- **Sync is manual and has no retry in the page**, and corrections overwrite rather than append (FSR-4.2.5).
- **Not measured:** the report card's 10 s budget, the 500 ms response target and the 10,000-session target.
- **The deployment stack has never been started** (no Docker on the development machine), and `alembic upgrade head` has been run on SQLite only.
- **The Python used for the tests is 3.10; the container uses 3.11.9.** The two have not been run together.
- **The release APK** is to be signed with the team's release key, which is not in the repository; the native Keystore code and the location
  prompt have not been tested on a phone.
