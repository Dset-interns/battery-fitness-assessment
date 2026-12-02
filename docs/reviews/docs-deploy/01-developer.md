# docs-deploy: developer hand-over (2 Dec 2026)

Branch `job/docs-deploy`, worktree `/Users/harshitharp/bfa-docs-deploy`, from `dev-hemanth` 0f175ee. Not committed (the orchestrator commits).
Did not touch `ios/iphone-pwa/index.html`, any result shape or any measurement code. No video or photo of a person was opened.

## Requirement IDs

FSR-4.1, FSR-4.2, FSR-12.1, FSR-12.2, FSR-4.2.API, .ER, .MODELS, .REPORT, .STATES, .SYNCQ, .VIDEO, .8, .5 (text only), U-SYNC.10, U-SYNC.11, U-SYNC.13, U-SYNC.17.

## What changed

| Area | Files | What |
|---|---|---|
| LLD | `docs/LLD.md` | Rewritten as sections A to J (about 9,400 words, 7 Mermaid diagrams: battery and session, capture, sit-up counting, shuttle turns, upload queue, upload sequence, ER). The pre-modularisation text it replaces (the "one file, sections of the page" description and the per-test prose) is removed; its per-test thresholds that are still true now live in section C and in the named constants. A status table at the top says what is built and what the page uses. |
| HLD | `docs/HLD.md` | Rewritten to ten sections (about 4,400 words, one diagram): purpose and sources, architecture, key design decisions, offline, AI approach, data zones, integrity, sync and production, security, quality, limits. Sections 5 to 7 kept in substance but corrected to what is built (page not yet using the state store, queue, uploader or signed-declaration sync). |
| Deployment | `backend/Dockerfile`, `backend/docker-compose.yml`, `backend/.dockerignore`, `backend/README.md`, `backend/app/db.py` | see below |
| Load test | `backend/scripts/load_test.py`, `backend/LOAD_TEST.md` | see below |
| Tests (new) | `backend/tests/test_deploy_files.py`, `backend/tests/test_load_test.py`, `backend/tests/test_er_diagram.py`, `tests/docs_lld.test.js` | see below |
| Matrix | `docs/matrix/requirements.json`, `docs/REQUIREMENTS_MATRIX.md` (generated), `docs/DOCUMENT_SCHEDULE.md` | rows listed above |
| Unrelated fix | `ios/iphone-pwa/sw.js` | see "Found on the way" |

### Deployment review: what was wrong and what I changed

- **Bug (real):** `Database.__init__` ran `Base.metadata.create_all` on every database. With PostgreSQL that lets the API create the tables before
  `alembic upgrade head`, which then fails with "already exists", and it would hide a missing migration. Now it runs on SQLite only
  (`app/db.py`); the regression test is `test_service_creates_tables_on_sqlite_only` (it builds a PostgreSQL URL pointing at a closed port and must not connect).
- Dockerfile: base `python:3.11-slim` (floating) to `python:3.11.9-slim-bookworm`; fixed numeric uid 10001; `VOLUME /data/media`; the HEALTHCHECK now has a
  timeout on the request, `--start-period` and `--retries`, in exec form; the comment that told people to run migrations by hand is replaced by the compose step.
- Compose: `postgres:16-alpine` to `postgres:16.4-alpine3.20`; **new `migrate` service** (`alembic upgrade head`, `restart: "no"`, waits for a healthy db);
  `api` waits for `migrate` to complete successfully and for a healthy db; **`POSTGRES_PASSWORD` had a default `change-me`: removed**, it is now required
  (`${POSTGRES_PASSWORD:?...}`); api healthcheck added; `restart: unless-stopped`; database port stays unpublished; `.dockerignore` now also keeps `.env`, keys,
  keystores and `.venv` out of the build context.
- Left as is: `BFA_CORS_ORIGINS` defaults to `*` (documented as a setting to restrict); `requirements.txt` stays lower-bounded, not pinned (said so in the LLD threat model).

### Load test

`load_test.py` now: reports requests, errors, p50, p95, p99 and max per endpoint (sync plus `/healthz`, `/v1/config`, and `/v1/stats` with `--export-key`); nearest-rank
percentiles; `--batch-size` (a phone sends its athletes in several sync requests); `--budget-ms` (default 500); `--max-error-pct` (default 0.1); `--label`. Exit 0 only when the
sync p95 is within the budget and the overall error rate within the limit; 1 when a limit is exceeded; 2 when nothing (or no sync request) was measured. The old
function `make_batch` keeps its signature (extra optional arguments). `LOAD_TEST.md` has the exact commands (bring-up, checks of the migrate step, scenarios A: 500 athletes
from one phone in batches of 25, 50, 100 and 500; B: 50 concurrent phones x 10 athletes; C: 50 phones x 100 athletes; three repeats), what to record, how to check the counts, and an
**empty** results table. It says in its first lines that nothing was run.

### Tests added (and what each proves)

- `test_deploy_files.py` (21): parses the Dockerfile and compose YAML and asserts: exact tags (no `latest`, no floating `3.11-slim`), non-root last `USER`, `HEALTHCHECK`,
  no secret-named ENV or ARG with a value, no copy of `.env` or keys, `pip --no-cache-dir`, migrations in the image, the migrate step runs `alembic upgrade head` once and the api waits for it,
  db and api healthchecks, db port unpublished, named volumes for the database and for `/data/media` (and it is the same path as `BFA_MEDIA_DIR`), no secret literal and no default in compose,
  every `BFA_*` name in compose is read by `app/config.py`. **The checker itself is tested against deliberately bad files** (11 Dockerfile and 13 compose mutations) so it is not vacuous.
- `test_load_test.py` (19): percentile arithmetic, per-endpoint summary, the verdict at the boundaries (p95 = budget passes, 0.1 percent passes), both limits, exit 2 cases, the report text, a fake server
  (fast, slow, failing, short-accepting, raising), and the in-process app on SQLite (labelled "SQLite floor, not a production figure").
- `test_er_diagram.py` (3): the ER block in `docs/LLD.md` equals the SQLAlchemy models (tables, columns, types, PK/FK/UK, nullability, foreign keys, cascades); a mutation is detected; every path of the real OpenAPI is named in the LLD.
- `tests/docs_lld.test.js` (18): every file path, function, constant and code the LLD and HLD cite in backticks exists in the code (the check is itself tested with names that do not exist; it
  first passed vacuously because it read its own source, which I caught and fixed), and section I has a row for each error case with a "what is seen" and a "what is logged" cell.

## How each statement in the documents was checked against the code

1. I read the modules named (situpCounter, motionTiming, queue, backoff, uploadPlan, uploader, attemptStore, stateStore, videoQuality, limits, storage, declaration, signer, gps, position, seal, sha256, verify,
   confidence, calibration, best, profiles, legs, cues, log, types) and the page's capture, finish, sync, router, recovery, report and consent code by reading line ranges (not the whole file), and the backend
   (`main.py`, `models.py`, `config.py`, `db.py`, `security.py`, `devices.py`, `uploads.py`, `declaration.py`, migrations `env.py` and `0001`).
2. Every threshold in sections B and C is a named constant I read, or the code line I cite by function name. Numbers I carried over from the old LLD text were re-read in the code (shuttle phases,
   endurance 80 to 1020 s, the 165 degree knee rule, the 0.6 s sit-back, 0.22 shoulder-ankle ratio) except where noted under "unsure".
3. "Built, not used by the page" was decided by grepping `index.html` for imports and calls: `stateStore`, `seal`, and everything in `src/sync` are not imported by the page; the page's `ACT.syncnow`,
   `buildSyncBatch` and `uploadMedia` are what it uses. The page's `buildSyncBatch` sends `video.declaration = h.video.decl` (the old unsigned declaration), not the signed `attempt.declaration`; the page never calls
   `PUT /v1/devices/{id}/signing-key`. Both are stated as planned.
4. The ER diagram is generated from `Base.metadata` and is held equal to it by a test. The route table is held to the OpenAPI by a test.
5. Page counts: no pandoc here. I converted both files to HTML with a small script and printed to A4 with the installed headless Chromium: LLD 11 pages (dense) to 13 (roomy), HLD 8 to 11. These are estimates
   (the Mermaid diagrams are sized by guess), so the matrix rows stay Partly.

## Found on the way (needs the orchestrator's eye)

1. **`npm run verify` was red on the base commit** (`tests/build_files.test.js`: `src/storage/stateStore.js` missing from `sw.js`). I added the module to the list and raised the cache to `bfa-shell-v16` (`ios/iphone-pwa/sw.js`, two lines). The
   structured-results job may make the same change: expect a trivial conflict, keep one copy.
2. **`POST /v1/media` (the upload the page uses today) does not call `check_bound`**, so a per-device token can upload media for an athlete of another device; and it checks no signed declaration. The LLD threat model says so. I did not change it (outside this job). Retiring it once the page uses the resumable upload is the real fix.
3. A withdrawal does not delete the partial file of an unfinished resumable upload (only `Media` files are removed). Stated in the threat model.
4. `docs/BRIDGE_SIGNING.md` says `tools/adb/signing_check.mjs` was written with the web side; it does not exist in the repository. The HLD calls that check planned.
5. `persist()` in the page has no guard: a full `localStorage` throws inside the finishing step and is logged as `JOURNAL_CLOSE_FAILED`. Listed as a gap in LLD section I; the planned fix is the state store.
6. The page's log is an in-memory ring (lost on close); camera-permission denial logs nothing. Listed.
7. The test virtualenv is Python 3.10 (`mypy.ini` says 3.10); the image is 3.11.9. Same as before my change, now stated in the HLD.

## Not verifiable here

- Docker and PostgreSQL are not installed: the image was never built, the compose stack never started, `alembic upgrade head` never run on PostgreSQL, and **no load-test figure on PostgreSQL exists**. The two image tags
  (`python:3.11.9-slim-bookworm`, `postgres:16.4-alpine3.20`) are from memory of published tags and could not be pulled to confirm; `docker compose config` and a first build will confirm them.
- A run of `load_test.py` against `uvicorn` on SQLite on this machine gave a sync p95 above 500 ms on a cold first batch (exit 1) at tiny sample sizes. That is a SQLite floor with 8 samples; it is not recorded anywhere as a result.
- The Kotlin Keystore code and the whole kill-and-recover path on a phone are not run here.
- Page counts are estimates (above). The documents have not had a senior or CTO review.

## Unsure about

- Sit & Reach auto-stop: the code gives 0.6 s after the athlete is no longer reaching (`satBack`); the old text also said "4 s after the hold", which I did not find and dropped.
- Height "green needs a valid, fresh scale reference": taken from the header of `calibration.js`, not traced through `evalHeight`.
- Broad jump "green only when body travel agrees": carried over from the old LLD, not re-read in `evalBroadJump`.
- Matrix: I marked FSR-4.2.ER, FSR-4.2.API and FSR-4.2.8 Done because each has a test that checks the claim (ER equal to the models, every route named, every case has a row). FSR-4.2.8 is "the LLD lists the cases", so the
  cases that the product does not handle (dark or bright video) are listed as gaps; if the owner reads that row as "the app handles them", it should be Partly. The HLD and LLD rows (FSR-4.1, 4.2, 12.1, 12.2) stay Partly.

## Verify

`npm run verify`: exit 0 (lint, tsc, 752 Vitest tests with the coverage gate, hygiene, matrix check, mypy strict on `app` and `scripts`, contract check, backend pytest 149 passed, coverage 97.3 percent, gate 90).
