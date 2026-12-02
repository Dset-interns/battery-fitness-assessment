# docs-deploy: senior review (2 Dec 2026)

Branch `job/docs-deploy`, commit 9921296 on 0f175ee. Reviewed `git diff 0f175ee..HEAD`, the code each document statement cites, the deployment files, the load-test script and runbook, the new tests and the matrix rows.
`npm run verify` run again by the reviewer in the worktree: exit 0 (53 test files, 752 Vitest tests, hygiene, matrix check, mypy, backend 149 passed, coverage 97.3 percent). No video or photo was opened; nothing in the diff opens, reads or uploads footage.

## Verdict: CHANGES REQUIRED

One BLOCKER (three symlinks committed) and two MAJOR findings (statements in the LLD that do not match the code). The deployment files, the `db.py` change and the load-test script are sound apart from the minor points below.

## How the documents were checked

I spot-checked 40 built, planned or gap statements against the code. These were confirmed: shuttle phase thresholds 0.88, 0.7, 0.15, 0.3; sit-up constants (28, 104, 46, 90, 32, 24, 0.68, 0.85, 0.25, 0.55); `READY_AT_MS` 1500 and `GO_AT_MS` 3500; 45 s window from the profile; the 7 to 30 s, 2.5 to 20 s, 3.5 to 130 cm, 85 to 215 cm and 1.2 to 25 m ranges; `MIN_FPS_FOR_GREEN` values and the 1 fps tolerance; `BLOCK_BELOW_FPS` 27 and `FULL_FPS_FROM` 29; 30 m run green rule (pose finish, 40 ms, 6 gaps, 1.5 times noise, steady phone); 800 m green rule and the 1.8 and 20 s lap rule; `HANDHELD_PCT` 0.4; `CAMERA_MOVE_MAX_FRACTION` 0.02; the 12 degree heading change; `MAX_ATTEMPTS` 12; the retryable status set (408, 425, 429, 5xx except 501); `RECONNECT_SPREAD_MS` 15 s; `MAX_RESUMES` 5; 8 MiB chunk limit; 409/422 codes of the upload; 503 with `Retry-After: 2` after three collisions; UUID5 athlete id; batches of 50 in `ACT.syncnow`; the page does not call `check_bound` in `POST /v1/media`; the Content Security Policy; the log event names in section I; every route and its scope in the section H table (checked against `openapi.json`); the 12-table count; the index list. The unsigned-declaration and not-wired statements (`stateStore`, `seal`, `src/sync`) agree with the page's imports.

Statements that do **not** match the code are findings 2 and 3.

## Findings

### BLOCKER

**B1. Three symlinks are committed: `.cache`, `backend/.venv`, `node_modules`.**
Files: `.cache`, `backend/.venv`, `node_modules` (mode 120000, added in this commit). Targets are `../battery-fitness-assessment/.cache`, `../../battery-fitness-assessment/backend/.venv` and `../battery-fitness-assessment/node_modules`.
Problem: the worktree set-up links created by the developer were added by `git add -A`. `.gitignore` has `node_modules/`, `backend/.venv/`, `.venv/` and `.cache/` with a trailing slash, which matches directories only, so a symlink is not ignored. Merged into `dev-hemanth` they (a) collide with the real `node_modules` and `backend/.venv` directories of the main tree, (b) in the main tree `.cache` would resolve to itself (a loop), (c) dangle in every other clone, and (d) put a path outside the repository into the evidence. `.cache` is where the synthetic footage is generated, so a link to it in the tree is the opposite of the footage rule. `npm run hygiene` does not catch tracked symlinks.
Fix: remove the three paths from the index (`git rm --cached .cache backend/.venv node_modules`) in a new commit on the branch (or an owner-approved amend: CLAUDE.md forbids history rewrites without approval), keep the symlinks on disk. Change `.gitignore` to patterns that also match a symlink (`/node_modules`, `/.cache`, `/backend/.venv`, without the trailing slash). Add a check to `npm run hygiene` that fails on any tracked file of mode 120000 (`git ls-files -s | awk '$1==120000'`), with a test.

### MAJOR

**M1. LLD section B2: the Sit & Reach auto-stop is described wrongly (the developer said they did not find the 4 s rule; it is in the code).**
`docs/LLD.md` (B2, "Recording ends at the first of"): "the Sit & Reach auto-stop (the athlete is no longer reaching for 0.6 s after a 2 s hold has been captured)".
Code: `ios/iphone-pwa/index.html:5054-5075`. After a steady 2 s hold with straight knees has been seen and `captureElapsed >= test.minSec`, the recording finishes on either (a) `satBack`: not reaching, where "reaching" means posture ok, `isReaching` and reach within 10 cm of the best hold, for 600 ms; or (b) `stillHolding && tFrame - srHold.at > 4000`: the athlete is still holding within 1.5 cm of the best hold and 4 s have passed since that hold was last improved by more than 1 cm. The comment at line 5054 says "or 4 s after the farthest hold so far". The old LLD text was right; the rewrite dropped it.
Fix: rewrite the clause to state both conditions, the 10 cm and 1.5 cm tolerances, the 1 cm improvement step, the 4.5 cm live steadiness (against 3.5 cm in scoring), and the `minSec` gate. Add the four-second condition to the section's list of stops.

**M2. LLD section C, "Confidence rules": the green rules of Height, Vertical jump and Broad jump are incomplete or wrong.**
- Height (`docs/LLD.md` table row 1): "green needs a valid, fresh scale reference (`calibration.js`); otherwise amber". Code, `index.html:2353-2356`: green needs a measured reference method (tape, person, wall, sticky150 or a4marker), **and** a spread of the middle 60 percent of readings at most 3.5 cm, **and** head roll at most 10 degrees, **and** the standing posture verified in at least 80 percent of frames; a spread over 5 cm is rejected (`valid` false, RED), not amber. The "fresh" condition lives in `calibrationState`, not in `evalHeight`; the developer took it from a header comment and did not trace it.
- Broad jump (row 5): "green only when body travel agrees with the heel reading". Code, `index.html:2948, 2954`: `calib && travelAgrees`, where `travelAgrees` is toe-to-heel distance between 0.65 and 1.05 times the body-centre travel. The scale reference is also required and the agreement band is not stated.
- Vertical jump (row 4) omits the guard `crossOk` (`index.html:2811, 2814`): fingertip rise and ankle lift must not differ by more than 25 cm one way or 12 cm the other, otherwise amber.
Fix: correct the three rows to the rules above, name the constants or the code lines, and re-run the citation test.

### MINOR

**m1. Matrix: FSR-4.2.API and FSR-4.2.8 are marked Done on tests that do not prove the claim.**
`docs/matrix/requirements.json` (ids FSR-4.2.API, FSR-4.2.8; the generated `docs/REQUIREMENTS_MATRIX.md`).
- `test_lld_names_every_route_of_the_api` (`backend/tests/test_er_diagram.py:77`) searches the whole LLD for each path string. It does not check the method, the scope or that the path sits in section H, so a wrong scope passes. (I checked the table against `openapi.json` by hand: it is correct today.)
- The FSR-4.2.8 test (`tests/docs_lld.test.js`) checks that a row exists and that two cells are not empty. It does not judge the content, and the LLD has the errors in M1 and M2. Both rows rest on an FSR that is not on this machine ("SECOND-HAND" in the evidence) and the parent rows FSR-4.1, FSR-4.2 are Partly "review pending".
- FSR-4.2.ER is fairly marked Done: the diagram is compared with `Base.metadata` for tables, columns, types, keys, nullability and cascades, and a mutation test shows the comparison can fail.
Fix: set FSR-4.2.API and FSR-4.2.8 to Partly (evidence: "the document lists them; contents not yet reviewed against the FSR"), or strengthen the route test to compare method and scope with `openapi.json` and keep Done only after the FSR wording is confirmed. Regenerate the matrix.

**m2. `tests/docs_lld.test.js`: the "name exists in the code" check can pass on a name that exists only in another document.**
Line 20-21: `CODE` includes `md`, `json` and `yml`, and the corpus excludes only LLD, HLD, reviews and the matrix. A function the LLD cites that exists only in `docs/TUNABLES.md` or `docs/Known_Issues.md` passes. The test header says it checks only existence, which is honest, but the matrix lists it as evidence for several "Partly" rows.
Fix: build the corpus from `.js`, `.mjs`, `.html`, `.py`, `.kt` (no `.md`, `.json`, `.yml`), and re-run; add a case to the self-test with a name that appears only in a `.md` file.

**m3. Load test: 0.1 percent and p95 are not sourced, and the error rate is diluted by the read requests.**
`backend/scripts/load_test.py:11-14, 38`, `backend/tests/test_load_test.py:136` ("the programme limits"), `backend/LOAD_TEST.md:7`, `docs/HLD.md:224`.
- The source for the 500 ms is the Concept Note target (checklist U-SYNC.11 "API response under 500 ms"); it does not say p95. The limit `DEFAULT_MAX_ERROR_PCT = 0.1` has no source in the repository (I searched `docs/`). The test calls both "the programme limits". CLAUDE.md: every threshold is a named constant with its source cited.
- The error rate is errors over all requests, including `GET /healthz` and `/v1/config` (and `/v1/stats`), which each phone sends after its syncs. In scenario B (2 sync and 4 reads per phone with `--export-key`) two thirds of the requests are reads; a sync error rate of about 0.3 percent passes the 0.1 percent limit. The runbook says the question is about sync.
Fix: add `docs/TUNABLES.md` entries for "sync latency budget: 500 ms at p95" and "error limit 0.1 percent" marked "engineering choice by the team, not a programme figure", and cite it in the script docstring; rename the test to `test_defaults_are_the_documented_limits`. Judge the error limit on the sync endpoint (keep the overall rate in the report), with a test where the reads are clean and 1 of 100 syncs fails.

**m4. `LOAD_TEST.md` commands use the wrong path after `cd backend`.**
Section 1 does `cd backend`; section 2 then runs `python backend/scripts/load_test.py`, and the prerequisites say `pip install -r backend/requirements-dev.txt`. From `backend/` these paths do not exist.
Fix: use `scripts/load_test.py` and `requirements-dev.txt` (or say "from the repository root" and put `cd ..` after the stack is up).

**m5. Compose: the database password is put in a URL without encoding, and the API port is published on all interfaces.**
`backend/docker-compose.yml`, `DATABASE_URL` (migrate and api) and `ports: ["8000:8000"]`.
- The documented generator (`openssl rand -hex 16`) is safe, but any password with `@`, `/`, `:` or `%` breaks the URL and the failure message is unhelpful. Say so next to the variable, or add a check.
- `8000:8000` binds 0.0.0.0 with no TLS; the file is a "local production-like stack". Bind `127.0.0.1:8000:8000` by default (or document that a TLS proxy must sit in front before it is exposed). The security table in the LLD already says there is no TLS.

**m6. Pinned images are old and not pinned by digest; the tags could not be pulled.**
`python:3.11.9-slim-bookworm` (April 2024) and `postgres:16.4-alpine3.20` (August 2024) exist as tags as far as I know, but the developer could not confirm them, and both have later security releases. The LLD supply-chain row says "pinned by tag, not by digest", which is honest. Fix: before the first real deployment, run `docker compose config` and a build, move to the current patch release of each, and record the digest. Until then keep the "not built" statement; nothing to change in the files for this review.

**m7. No schema check at start-up on PostgreSQL.**
`backend/app/db.py:40-44`. The change itself is correct and cannot affect SQLite: `dialect.name == "sqlite"` is true for every SQLite URL, including `:memory:` used by the tests, so dev and test behave as before; on PostgreSQL the tables come only from `alembic upgrade head`, which `backend/tests/test_migrations.py` holds equal to the models. The regression test builds a `Database` on a closed port and relies on the constructor not connecting (true for SQLAlchemy engines; `pool_pre_ping` connects lazily). The one new risk: an API started against a PostgreSQL database that was never migrated now fails at the first query with a 500, and `GET /healthz` (`select(1)`) still says `database: up`, so the compose healthcheck would show a healthy API with no tables. In compose this is covered by `service_completed_successfully`, but not for other deployments.
Fix: have `/healthz` also confirm the schema (for example `select 1 from alembic_version`, or one `select` on a mapped table) and answer 503 when the table is missing, with a test on an empty SQLite file that bypasses `create_all`. Not required to merge if the owner accepts it as a follow-up; record it in `docs/Known_Issues.md` if so.

**m8. `sw.js` conflicts with `job/structured-results` and `job/measurement-guide`.**
`git merge-tree` of this branch with either shows one conflict, in `ios/iphone-pwa/sw.js` (the `MODULES` line and `CACHE`). Both other branches already contain `src/storage/stateStore.js` and also set `bfa-shell-v16`. The edit here is out of the scope of a documents and deployment job.
Fix: drop the `sw.js` change from this branch (rebase it away) and merge after the other branch, or resolve by taking the other branch's line and keep `tests/build_files.test.js` green. Do not merge two different `bfa-shell-v16` lists; whichever merges last must raise the cache to v17 if the file list differs from what was already deployed.

**m9. HLD wording that says built what is not, and one licence statement.**
- `docs/HLD.md` section 2, decision table: "Pure measurement modules, the page only wires them". The LLD (section A) says the four pose evaluators, the ball analyser and the scorer are still in `index.html`. State "most measurement rules" and refer to LLD section A.
- Same table, "Structured results, translated only when shown": this is on another unmerged branch (`docs/reviews/structured-results`), and the page today still stores text. Mark it **planned (job structured-results)**.
- "Dependencies and licences": "FastAPI, Pydantic, SQLAlchemy, Alembic, Uvicorn and the PostgreSQL driver (MIT or BSD)". `psycopg` 3 is LGPL-3.0, so the sentence is wrong for a document used for the hand-over of intellectual property to SAI. Say so (and that it is used as a dynamically linked library), or list each licence.

**m10. Out-of-scope security gap found by the developer is only in the LLD.**
`backend/app/main.py:244` `POST /v1/media` does not call `check_bound`: a per-device token can store media for an athlete of another device, and no declaration is checked. The LLD threat model says so, but `docs/Known_Issues.md` has no entry. Fix: add it to Known_Issues with an owner and the fix (move the page to the resumable upload, then remove the route or add `check_bound` and a declaration check), and open a follow-up task. This is a MAJOR defect for the code, not for this documentation job, which states it plainly.

### NIT

- n1. `docs/reviews/docs-deploy/01-developer.md` says "Not committed (the orchestrator commits)" but the branch has the commit; also its "Unsure about" notes on Height, Broad jump and Sit & Reach auto-stop were the three places where the documents are wrong (M1, M2). Update the file when the fixes are made.
- n2. `backend/Dockerfile`: the `migrate` service inherits the image `HEALTHCHECK` for a one-off container that never serves; harmless, but a `healthcheck: {disable: true}` on `migrate` avoids a pointless "unhealthy" line in `docker compose ps` if the migration takes more than the start period.
- n3. The Dockerfile and compose both define the health check (identical); keep one place to change.
- n4. `docs/LLD.md` I: the "built" label on the camera-permission row has a gap in the same cell ("built; **gap**: no log entry"); use one status word per row so a reader (and the test) can count gaps.
- n5. `tests/docs_lld.test.js` uses `import.meta.dirname`, which needs Node 20.11 or later; state the minimum Node version in the file or use `fileURLToPath`.

## Checks asked for, answered

- **Compose and Dockerfile security.** No secret baked in or with a default (`POSTGRES_PASSWORD` default removed, all five `:?` required); fixed numeric non-root user 10001; last `USER` is not root; the database port is not published; `.dockerignore` excludes `.env`, keys, keystores, `.venv`, tests; no `latest`; `pip --no-cache-dir`; `restart: unless-stopped` on `db` and `api`, `"no"` on `migrate`. The healthcheck uses exec form with a request timeout. Open points are m5 and m6.
- **`db.py`.** See m7; SQLite development and tests unchanged; PostgreSQL migration no longer collides with `create_all`. The alembic `env.py` reads `DATABASE_URL` through `get_settings()`, which does not require the other settings, so the `migrate` service needs only that variable. Confirmed.
- **`load_test.py`.** The nearest-rank percentile equals integer `ceil(p*n/100)` for p in 50, 95, 99 and n from 1 to 5000 (I checked by program); p99 with fewer than 100 samples is the maximum, as the runbook says; the boundary (p95 equal to the budget passes) and the 0.1 percent boundary are tested; exit 0, 1, 2 as documented; exceptions count as errors with their time; `--batch-size 0` means all of a phone's athletes in one request, and over 500 would meet the server's 413 (counted as errors). Timing tests use wide margins (3 ms against 2000 ms, 20 ms against 1 ms) and are not flaky. Issues: m3, m4.
- **Invented numbers.** None found. The runbook table is empty and says not run. The only numbers in the new text are thresholds from the code, the Concept Note target (500 ms) and the unsourced 0.1 percent (m3).
- **Standards.** No empty catch; `_timed` catches `Exception` and records the failure as a sample (commented); the docs are English only, which is right for developer documents; no network call except the load script's target; no debug output besides the report.
- **Footage rule.** Nothing opens, reads or uploads video or photos. The B1 symlink to `.cache` (generated synthetic footage) must still be removed.

## Required before the next review

B1, M1, M2. m1, m3, m4, m8 and m9 should be done in the same round (small); m5, m6, m7 and m10 may be recorded as follow-ups in `docs/Known_Issues.md` if the owner agrees.

CHANGES REQUIRED
