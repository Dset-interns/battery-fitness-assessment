# docs-deploy: developer hand-over (2 Dec 2026)

Branch `job/docs-deploy`, worktree `/Users/harshitharp/bfa-docs-deploy`, from `dev-hemanth` 0f175ee. Round 1 was committed by the orchestrator (9921296); round 2 is committed on the branch as described at the end.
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
| Tests (new) | `backend/tests/test_deploy_files.py`, `backend/tests/test_load_test.py`, `backend/tests/test_er_diagram.py`, `tests/project/docs_lld.test.js` | see below |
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
- `tests/project/docs_lld.test.js` (18): every file path, function, constant and code the LLD and HLD cite in backticks exists in the code (the check is itself tested with names that do not exist; it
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

1. **`npm run verify` was red on the base commit** (`tests/project/build_files.test.js`: `src/storage/stateStore.js` missing from `sw.js`). I added the module to the list and raised the cache to `bfa-shell-v16` (`ios/iphone-pwa/sw.js`, two lines). The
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


---

# Round 2 (after 02-senior.md, CHANGES REQUIRED)

I did not touch `ios/iphone-pwa/sw.js` (the orchestrator resolves it at rebase), `index.html`, any measurement code or the `POST /v1/media` endpoint. No video or photo of a person was opened.

| Finding | What I did |
|---|---|
| **B1** symlinks | The three tracked links were already removed from the index by the orchestrator. Test first: `trackedSymlinks` in `tests/project/hygiene.test.js` (synthetic `git ls-files -s` lines: mode 120000 fails and names the path; ordinary files, executables and submodule links pass; a path with a space). Then `tools/release/hygiene.mjs` gets `trackedSymlinks` and a new check "no symbolic link tracked" in `npm run hygiene`. `.gitignore` now uses `node_modules`, `.cache`, `.venv` and `/backend/.venv` with no trailing slash (a trailing slash matches directories only, so a symlink was not ignored); `git status` no longer shows the links. |
| **M1** Sit & Reach stop | LLD B2 rewritten from the code (`index.html`, the Sit & Reach block after the sit-up live count): applies only after a steady 2 s hold with straight knees (live tolerance 4.5 cm, against 3.5 cm in the scoring) and `captureElapsed >= test.minSec`; stops at the first of (a) `satBack`: not reaching for 600 ms, reaching meaning posture ok, `isReaching` and reach within 10 cm of the best hold, or (b) `stillHolding` (within 1.5 cm of the best hold) with more than 4 s since the best hold last improved by more than 1 cm. While moving, only (a) stops it. |
| **M2** confidence rules | LLD section C rows corrected from `computeAttemptResultCore`: Height green needs a measured reference method (tape, person, wall, sticky150, a4marker), spread of the middle 60 percent of the best window at most 3.5 cm, median head roll at most 10 degrees, posture verified in at least 80 percent of frames; spread over 5 cm is rejected, red, no number; freshness of the reference is `calibrationState`, not `evalHeight`. Vertical jump: scale reference, `crossOk` (fingertip rise minus ankle lift between -12 and +25 cm) and `sideOnShare` at least 70 percent. Broad jump: scale reference and `travelAgrees` (toe-to-heel between 0.65 and 1.05 times the body-centre travel). Citations are by name; `tests/project/docs_lld.test.js` re-run. |
| **m1** | FSR-4.2.API and FSR-4.2.8 set to Partly with what is missing (the route test does not compare method or scope; the case test checks a row exists, not that its content is right, and the first version of the section had wrong statements it did not catch; no FSR review). FSR-4.2.ER stays Done. |
| **m2** | `tests/project/docs_lld.test.js` corpus is `.js .mjs .html .py .kt` only; a self-test asserts the corpus has no `.md`, `.json`, `.yml`, `.sql` or `.sh` file and that a name absent from it is reported. All names the LLD and HLD cite still exist in code. |
| **m3** | Tests first (red, then green): the limit is judged on the sync endpoint alone (1 failed sync of 100 with clean reads now fails; failed reads are reported as "overall error rate" but do not decide). `docs/TUNABLES.md` has a new "Load test" section: 500 ms is U-SYNC.11 (it names neither percentile nor endpoint), p95 and 0.1 percent are our own engineering choices, "not a programme figure". The script docstring, `LOAD_TEST.md`, the HLD and the test name (`test_defaults_are_the_documented_limits`) say so. The FakeClient in the tests now fails only syncs, so the test no longer depends on the call order. |
| **m4** | `LOAD_TEST.md`: paths are `scripts/load_test.py` and `requirements-dev.txt` (the commands run from `backend/`); the results table gained a column for the overall error rate. |
| **m5** | Compose: the API port is `127.0.0.1:8000:8000` with a comment that a TLS proxy must sit in front; a comment and a test say `POSTGRES_PASSWORD` goes into the URL and must be URL-safe (`openssl rand -hex 16` is). Test first: `test_the_api_port_is_published_on_the_loopback_only_by_default`, the checker now flags a published-on-all-interfaces port (tested with `8000:8000` and `0.0.0.0:8000:8000`). |
| **m6** | `backend/README.md` and new KI-011 say the tags are unconfirmed, old patch releases, with no digest; no digest was guessed. |
| **m7** | Made small: `/healthz` now also checks that the `devices` table exists and answers 503 "run `alembic upgrade head`" otherwise. Test first: `test_healthz_answers_503_when_the_schema_is_missing_and_ok_when_it_is_there` (drops the tables of an in-memory SQLite app). OpenAPI contract unchanged (`--check` passes). |
| **m9** | HLD: measurement modules "most of them", the structured-results row and section 5 marked planned (job structured-results; the page stores text today, KI-007); the licence sentence now says psycopg 3 is LGPL-3.0 (dynamically linked, unmodified), cryptography Apache 2.0 or BSD, and points to the planned `DEPENDENCIES.md`. LLD G corrected the same way (the stored method text is in the language of the screen it was made on). |
| **m10** | `docs/Known_Issues.md`: KI-009 (`POST /v1/media` has no `check_bound` and no declaration check; owner, fix path), KI-010 (withdrawal leaves the partial file of an unfinished upload), KI-011 (images unconfirmed). `docs/matrix/TIERS.md` has a note that review findings outside a row's scope go to Known_Issues and are cited in the row they violate; U-ANS.29's evidence cites KI-009. The endpoint is not changed. |
| **m8** | Left for the orchestrator (sw.js). |
| n1 | This file updated: the "unsure" notes on Sit & Reach, Height and Broad jump were exactly the three wrong places; they are now corrected from the code. |
| n2, n3 | `migrate` has `healthcheck: {disable: true}`; the health check is defined once, in the Dockerfile (compose's duplicate removed; the compose checker accepts the image's check, with a test that it exists). |
| n4 | The camera-permission row of LLD section I now carries one status word ("gap"). |
| n5 | `tests/project/docs_lld.test.js` uses `fileURLToPath` instead of `import.meta.dirname`. |

## Not verifiable here (unchanged)

No Docker or PostgreSQL: the image and the stack were never built or started, and no PostgreSQL latency figure exists. The `/healthz` schema check was tested on SQLite only. The Sit & Reach, Height, Broad jump and Vertical jump statements were read from the code; none was run on a phone.

## Round 2, last items (m11, m12, n6 to n8)

| Item | What I did |
|---|---|
| **m11** | `backend/LOAD_TEST.md`: the API is published on `127.0.0.1` only, so the runbook now says to run the generator on the same machine (the result must say it competes for CPU) or from another machine through `ssh -L 8000:127.0.0.1:8000 <host>`; not to change the binding, and to record which in the "Generator machine" column. The broken nested backticks are fixed (`` (`pip install -r requirements-dev.txt`, run from `backend/`) ``). Test first: `test_load_test_runbook_matches_the_loopback_binding`. |
| **m12** | Test first: `test_healthz_503_is_declared_in_the_contract_and_documented_as_a_readiness_check`. The route now declares `responses={503: ...}` and its summary is "Readiness check: ..."; `openapi.json` and `docs/API_Spec.yaml` regenerated with `export_contract.py` (the `--check` stays green). The LLD section H table, `backend/README.md` and the runbook say `/healthz` is a **readiness** check (503 until the schema exists, so a liveness probe on it would restart the API in a loop while a migration is pending) and that `/v1/config`, which does not touch the database, is the liveness check; the runbook shows the expected 503 text. The Dockerfile `HEALTHCHECK` still uses `/healthz`: it marks the container unhealthy and does not restart it. |
| n6 | LLD Vertical jump row: a recording with no shoulder reading at all is not held against the athlete (`sideOnShare`). |
| n7 | Comment in `healthz`: a missing schema, not a version check (comparing `alembic_version` with the head revision is a later task); a test asserts the comment stays. |
| n8 | `.gitignore`: the orphan comment is removed and `/backend/.venv` sits under the right one. |

`sw.js` and the Known_Issues numbering are untouched. Not run here: PostgreSQL (the 503 path was tested on SQLite only).
