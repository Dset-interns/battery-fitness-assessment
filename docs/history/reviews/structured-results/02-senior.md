# 02-senior: structured results (KI-006, KI-007, KI-008)

**Branch:** `job/structured-results`, work commit 683e8b9 on base 9b98904. **Reviewed:** `git diff 9b98904..HEAD` (45 files), against CLAUDE.md.
**`npm run verify` run by me on the branch:** exit 0 (Vitest 831 passed in 56 files; tsc, eslint, hygiene, `matrix check passed`; backend pytest 106 passed, coverage 97 %). Playwright is not part of `verify`; I did not re-run it and rely on the developer's report.
**Footage rule:** nothing opens, reads or uploads real video or photos. Tests and seeds use the synthetic generators (`tests/helpers/gen.js`) and hand-made records. No network call was added (`fetch` is only the existing sync and media calls). No `console.*`, no empty `catch`, no secrets in the diff.

## Verdict on the four focus points

1. **Bands, measurements, reasons (focus 1): PASS.** I diffed the old and new `computeAttemptResultCore` (base lines 2304-2975 against new 2307-2954) and compared every band condition and every numeric value line by line. No band condition, no threshold and no measured value changed. All `value:` expressions are the same (`Number(h.toFixed(1))`, `Math.round(an.m*100)`, `Number(an.time.toFixed(2))`, ...). Every non-green path is the exact negation of its band:
   - Height (`index.html:2355` against `2364-2367`): band = `isRung12 && spread<=3.5 && roll<=10 && postureVerified`; reasons = `!isRung12`, `!(spread<=3.5)`, `!(roll<=10)`, `!postureVerified`. Rejection = `!(spread<=5)` gives `HEIGHT_UNSTEADY`. NaN-safe (the negations use `!(x<=k)`, so a NaN gives amber and a reason, as the band does).
   - Sit-and-reach: `isCalib` against `SITREACH_NO_REFERENCE` (`:2461-2462`).
   - 30 m: five conditions of `good` against five reasons (`:2479-2487`), including `finishSource!=="pose"` giving `FINISH_FROM_MOTION_CENTRE` (`finishAudit` is `valid:false` for any non-pose source, same as the old audit line).
   - Shuttle: always amber, `SHUTTLE_LINES_UNVERIFIED` always present (`:2511`).
   - Ball: `an.amber = beyond||sparse||frameMs>45` (`:3311`) plus `cam>HANDHELD_PCT` against four reasons (`:2539-2542`).
   - 800 m: four conditions of `good` against four reasons (`:2564-2569`).
   - Vertical jump: `calib && crossOk && side.ok` against `!calib`, `!crossOk`, `!side.ok` (`:2804-2806`). Broad jump: `calib && travelAgrees` against `!calib`, `!travelAgrees`.
   - Sit-ups: `kneeDeg > KNEE_AMBER_DEG` against `KNEE_OVER`.
   - Caps: `applyShortClip`, `applyPhoneLimits` and `applyVideoQuality` add one reason per cap, with the same conditions as before.
   - `rejectKind`: the old regex `/FOUL|फाउल|नियम उल्लंघन/` on the headline is replaced by the `foul` flag on the catalogue. I checked every old rejection against it: the foul set (hold not held, knees, uneven reach, vertical-jump run-up, no standing reach, three broad-jump fouls, sit-up never flat, all fouled) is identical to the old one, and the rest are free retakes as before.
2. **migrate.js (focus 2): mostly sound; one data-loss defect (M2) and two robustness gaps (m1, m2).** Unreadable text is kept under `legacy` and an unreadable amber result gets `LEGACY_TEXT`, never a guessed reason. I checked the regexes against the base source strings (broad-jump heads, height audit, sit-up rep lines, caps): they match. The only inferred reasons are ones the old record proves (a number over its band, a method name that implies "no reference", the always-amber shuttle). Ran it by hand: an old height with only a head-roll cause gives `LEGACY_TEXT` (nothing invented).
3. **No display text stored (focus 3): PASS.** `rejected()`, every scorer, `situpCounter`, `saveManual`, the caps and the sprint audit store `{code, params}` only. The page-source tests (`result_reasons_page.test.js:333-366`) and the round-trip test (`:305-322`) guard it. `index.html:3043-3050` renders at show time and uses `legacy` text only for migrated records.
4. **NEW-HI Hindi (focus 4): acceptable with nits.** 75 `NEW-HI` markers, 145 codes. I scanned every Hindi template for stray Latin words, zero-width characters and double spaces: clean (only `AI`, `cm`, `fps`, `ms`, `CPU`, `A4`, `2c`). Placeholders match the English. The Devanagari reads naturally. Nits N2.

## Findings

### MAJOR

**M1. The requirements matrix was not updated (CLAUDE.md "Update `docs/REQUIREMENTS_MATRIX.md` in the same commit as the code it covers").** The developer file admits it. `matrix check` passes only because it checks that a cited line is not past the end of a file, not that it still points at the right code; the ~100 added lines in `index.html` have shifted every cited line. Rows in `docs/matrix/requirements.json` that must change, and why (then run `npm run matrix` to re-render `docs/REQUIREMENTS_MATRIX.md`):
- **CN-8.2.2** (Partly): evidence says "the reason in the method and the audit". It is now `reasons[]` of `{code, params}`; every amber or red result has at least one, proven by `tests/pages/result_reasons_page.test.js` for all nine scorers and the three caps. Add the code files `src/core/reasons.js`, `src/protocol/limits.js`, `src/protocol/videoQuality.js`, and the new test titles. Status stays Partly (pilot comparison still missing).
- **S-ERR.2** (Partly): "10 audit 'detail:' strings are English only" is no longer true (audit lines are catalogue entries with English and Hindi). Update the remaining gaps (sync error text with `e.message`; the short-clip toast is still inline). Cited lines `index.html:5510` and `:5593` are stale.
- **S-ERR.3** (Partly): the job lists it, but the commit adds no logging. Either leave the row unchanged and say in the evidence that this job did not touch it, or add the migration-failure log (m1) and then update it. Do not claim it silently.
- **S-I18N.1** (Partly): same stale "10 audit 'detail:' strings" claim. Remaining English literals: splash, report header. Note that `englishLabel`/`LABELS` are English by design and are only for CSV and sync. Cited `index.html:469`, `:5388` need re-pointing.
- **S-I18N.2** (Partly): "the English-only strings listed under S-I18N.1 are the gap" must change; add that 75 new Hindi strings are model-written and unreviewed (KI-005).
- **S-I18N.3** (Missing, to become Partly): `tests/core/core_reasons.test.js` ("gives every code ... English AND Hindi, the Hindi in Devanagari", "well-formed placeholders") now fails the build if a catalogue code has no Hindi. It covers the catalogue only, not the other `t(en, hi)` calls. Add the test titles and `src/core/reasons.js`.
- **K-0.9** and **K-10.7**: they describe "the local `mmss` helper that writes the audit and rejection text ... shows 1:60". That helper is gone: `TIME_NOT_REALISTIC_RUN` and `AUDIT_TIMING_RUN` use `{time:mmss}` through `formatMinSec`. Update the evidence and cite `src/core/reasons.js`.
- **CN-6.2.1** (Partly): "audit trail ... tested for sit-ups, not for the other tests" is out of date (all nine scorers are now driven through `computeAttemptResult`); lines `:2368`, `:2292` are stale.
- **K-3.13** (hold shorter than 2 s "rejected as a foul"): now `SITREACH_HOLD_NOT_HELD` with `foul: true`; lines `:2242` and `:2380` are stale (`sitReachBestHold` is at `:2277`, the rejection at `:2421`).
- **K-3.8** and **K-5.4**, **K-4.7**: foul rejections are now catalogue codes (`SITREACH_KNEES`, `BJ_STEPPED_BACK`, `VJ_RUNUP`); say so.
- **K-4.2** (side-on amber "with the reason"): now `NOT_SIDE_ON` with `share`; cited lines `:2074`, `:2542` stale; test titles changed.
- **K-8.4** (shuttle always amber): now reason `SHUTTLE_LINES_UNVERIFIED`; line `:2476` stale; it has no test listed, so add `result_reasons_page.test.js` "shuttle: always amber".
- **K-9.4** and **U-ANS.17** (knee over 90 amber): reason is `KNEE_OVER`; `situpCounter.js:213` is stale.
- **K-9.16** ("listed in the audit"): now `REP_FOUL` lines with `rule` and `fouls` codes; **U-ANS.24**: now `REP_IN_PROGRESS`.
- **K-9.10** / **K-9.17** (live count): add KI-008, the `#liveRepCount` live region (`role=status`, `aria-live=polite`); the e2e now reads it from text.
- **CN-6.1.RC-3** (report card in Hindi and English, "no test"): `tests/pages/result_language_page.test.js` and the pose-situps e2e now check the report card language switch; update evidence and tests (still Partly: no Devanagari font bundled, Hindi unreviewed).
- **CN-6.3.4** (video below 720p capped) and **CN-8.2.1**, **R-C27**, **CN-6.3.1-ENFORCE-MIN**: the reasons are now `VIDEO_BELOW_REQUIRED`, `FRAME_RATE_LOW`/`POSE_ON_CPU`, `SHORT_CLIP`; update wording and test titles (`tests/measure/confidence.test.js`, `tests/protocol/*` were edited).
- **R-C10** (Partly): "the phone-side batch builder has no test": the text part is now `src/export/syncText.js`, tested in `core_migrate.test.js` ("what the sync sends"); `buildSyncBatch` is still untested. The cited `index.html:3105` is now `:3124`.
- **S-PILOT.1** (Done): the results file has `reason_codes` and `reason_labels` instead of `reject_reason`; cite `tests/project/pilot_csv.test.js`. **S-PILOT.2**: `agreement.mjs` reads `reason_labels` or the old `reject_reason`.
- **S-TEST.4**: the pose e2e reads the live count from text and asserts the region's role and aria-live.
- **U-RPT.11** (cited `index.html:3661`, `:5387`) and **CN-6.1.RC-7** (`:5485`): re-point the stale lines.
Fix expected: edit these rows in one go, re-render the matrix, and add a check (or a note in `tools/matrix`) so a cited line that no longer holds its text fails. Until then the CLAUDE.md standard is broken.

**M2. `migrate.js:284-285` silently drops readable audit data of old height records, against its own header ("Nothing is lost", line 10).** The regex captures `scale` (`m[6]`) and `off-wall` (`m[7]`) and the posture flag, then builds `AUDIT_HEIGHT` from `m[1..5], m[8], m[9]` only. Run on an old wall-mark height record (`scale: sticky note 150 cm`, `off-wall 12 cm (corrected)`, posture not verified) the migrated audit holds one line with no scale source, no off-wall correction and no posture line (only the reason survives). The new scorer writes `AUDIT_HEIGHT_SCALE`, `AUDIT_HEIGHT_OFF_WALL` and `AUDIT_HEIGHT_POSTURE_UNVERIFIED` as separate lines (`index.html:2369-2371`), so the catalogue has the codes. Since the old text is overwritten, this is permanent loss of the measurement trail (wall-reference scale and off-wall correction are what explains a height).
Fix: in the `Standing Height` branch of `parseAuditLine` return an array (or push extra lines in `readAudit`) so that `m[6]` gives `AUDIT_HEIGHT_SCALE {scale}`, `m[7]` gives `AUDIT_HEIGHT_OFF_WALL {cm}` and the posture phrase gives `AUDIT_HEIGHT_POSTURE_UNVERIFIED {valid:false}`, with `valid` from the old line. Add a test with all three present, and a property test that for every recognised old audit line the numbers in the old text all appear somewhere in the migrated record.

### MINOR

**m1. `migrate.js:339-343` and `index.html:590`: migration can throw at start-up and is unguarded.** `migrateResult({..., audit:[null]})` throws `Cannot read properties of null (reading 'label')` (checked). `migrateState` runs before the app exists, so one odd record would leave a field phone unusable, with no log entry (CLAUDE.md: failures give a log entry; S-ERR.3). Fix: wrap the per-record call in `migrateState` in `try/catch`; on error keep the record as it was, mark it `legacy: { error: true }` and `reasons:[LEGACY_TEXT]` if not green, and write `logEvent("error","MIGRATE_RESULT_FAILED",{key, message})`. Add a test with `audit:[null]`, `attemptsHistory:[null]`, `results:{k:5}`.

**m2. The migration is one-way with no copy of the old state.** The recognised parts of the old text are discarded, and the developer says it was never tried on a phone. Fix: before the first `persist()` of a migrated state, keep the raw old string under a second key (for example `sai_ios_state_v5_schema1`) when it is under a size limit you choose, remove it in a later release, and document the decision in `docs/Known_Issues.md` (or state why you chose not to).

**m3. Thresholds are written twice as bare literals (CLAUDE.md "Every threshold is a named constant with its source cited").** Each band condition and its reason both carry the number: `3.5`, `10`, `5` (height, `index.html:2355-2366`, `2380`), `40`, `6`, `1.5` (`:2479-2487`, `:2564-2569`), `45` (`:2541`, `an.amber` at `:3311`), `0.4` is a constant already. A later tuning of one copy would leave a reason that says the wrong number while the band is right, and nothing fails. In `migrate.js` the same limits (`3.5`, `40`, `6`, `1.5`, `90`, `28`, `46`, `104`) are repeated again. Fix: export named constants (for example `HEIGHT_GREEN_SPREAD_CM`, `HEIGHT_REJECT_SPREAD_CM`, `GREEN_FRAME_MS`, `GREEN_MAX_GAPS`, `GREEN_MIN_START_RATIO`, `BALL_GREEN_FRAME_MS`) from the module that owns the rule, cite the source (TUNABLES.md entry) in each, and use the same constant in the band, the reason and the migration.

**m4. Missing boundary tests for the "exact negation" claim.** The tests cover "each cause on its own" but never the value exactly on the limit (spread 3.5, roll 10, frameMs 40, gaps 6, ratio 1.5, camPct 0.4, share at `MIN_SIDE_ON_SHARE`, crossDiff 25 and -12, travel 0.65 and 1.05): green with no reason on the limit, amber with exactly one reason just past it. Fix: add them in `result_reasons_page.test.js`.

**m5. Rounding makes a reason contradict itself at the boundary.** `HEIGHT_SPREAD` (`{spread:1}` against `{maxCm:1}`), `FRAME_TIME_HIGH` (`{frameMs:0}` against `{maxMs}`), `START_SIGNAL_WEAK` (`{ratio:1}` against `{minRatio:1}`), `SHORT_CLIP` (`seconds` rounded to 0 decimals against `minSec`). A spread of 3.54 reads "varied by 3.5 cm, over the 3.5 cm allowed"; 9.96 s reads "10 s recorded, under the 10 s minimum". Fix: use two decimals for these templates (`reasons.js:33`, `:46`, `:48`, `:54`), or round the stored number up to the displayed precision.

**m6. `calib` without `cmPerPx` gives green with no reason, and the old note is gone (`index.html:2595`, `:2833`, `:2931`, `:2804`).** The scale falls back to the athlete's height, and the band says GREEN because `calib` is truthy. The base broad-jump method text said so (`calib?.cmPerPx ? "" : " · " + refHeight...`); the new code says nothing. The developer flagged it. Fix: either make band and reason use one predicate (`calib && calib.cmPerPx`; a band change that the owner must accept), or add a test proving the page never passes a `calib` without `cmPerPx` to these two scorers and record that in a comment.

**m7. `SITREACH_KNEES` merges two causes (`index.html:2431-2433`, `reasons.js:151`).** The band `kneeFoulRatio > 0.15` (a knee lifted while the angle is fine) now reads "Knees bent or lifted ... (170°, must stay flat >=165°)", quoting an angle that passes. The old headline named the two causes separately. Fix: two codes (`SITREACH_KNEES_BENT`, `SITREACH_KNEE_LIFTED`), both `foul: true`, chosen by the same test the old code used.

**m8. A sit-up rep with two fouls loses the rule number of the second (`situpCounter.js:244`, `index.html:3089`, `reasons.js:69-73`).** The audit keeps only `ruleOf(r.fouls[0])`, and the `FOUL_*` parts no longer carry "Rule 2c:". The old line kept "Rule 2a: ... · Rule 2c: ...". The rule is still derivable from the codes but is not shown. Fix: render each part with its rule (`${rule} ${ruleOf(label)}: ...`) in the rep list and the report, as `foulText` already does for the live flash.

**m9. Migration fixtures are hand-written, not produced by the old scorer.** The regexes match the base source as I read it, but an old record from a real device has never been migrated (the developer says so). Fix: generate golden old records once, by running the scorers at 9b98904 on the synthetic generators, store them under `tests/fixtures/` and migrate them in `core_migrate.test.js`; assert `reasons`, band and the presence of every number.

**m10. Docs stale.** `docs/LLD.md:16-17` still describes `{..., method, audit[]}` with the reason "in `method` and `audit`". `docs/API_Spec.yaml` (and `backend/app/schemas.py` `AuditItem`) do not declare the audit fields `code`, `params`, `rule` that the phone now sends (accepted only through `extra="allow"`), and no backend test sends them. Fix: update LLD (resultSchema 2, the catalogue, `legacy`), declare the three optional fields on `AuditItem` (regenerate `openapi.json` and the YAML), and add one test in `backend/tests/test_uploads.py` that sends them and reads them back.

### NIT

- **N1. Dead code and leftovers.** `migrate.js:179` `void amber;` (the parameter is used above it), `:378` `void _m; void _a;` (use rest destructuring without the unused names), `:35` the clause `|| r.method !== undefined` is redundant, `:205` (`^FOUL — knee` / the Hindi head) can never match a headline (old knee heads are English and caught by `:204`), `e2e/helpers/fakePose.mjs:275` unused `_label`, `_hint`. `index.html:2455` `handsChecked` is computed and never used, while the comment above it says green must not be claimed without both hands seen (pre-existing since the base, not this job, but worth its own ticket).
- **N2. Hindi.** The new strings use "नतीजा" where the rest of the app (`TX`) uses "परिणाम", and "cm" where the old strings use "सेमी" (93 "cm" against 6 "सेमी" in `reasons.js`): pick one for KI-005. Sixteen codes whose Hindi is a new join of an old headline and detail are not marked `NEW-HI` although the sentence is new: `TOO_CLOSE`, `TOO_FAR`, `PHONE_NOT_STEADY`, `NO_START`, `TIME_NOT_REALISTIC`, `TIME_NOT_REALISTIC_RUN`, `BALL_DISTANCE_NOT_REALISTIC`, `VJ_PHONE_MOVED`, `SITUP_NO_FRAMES`, `GATE_SITUP_*` and the `FOUL_*` parts; mark them so the native-speaker review sees them.
- **N3. Unrounded floats are stored in `params`** (`frameMs`, `ratio`, `ankleCm`, `flightMs`, `kneeDeg`, `kneeDeg` per rep), which grows `localStorage` and the sync body. Round at the point of storing, to the precision the template shows, as the height params already do.
- **N4. `adaptResult` (`index.html:3059`) builds `All n attempts rejected: why` and `retest` from translated pieces with string concatenation; fine today, but move the sentence into the catalogue when the Hindi review happens.

## Items checked and found sound
- `rejectKind` default (`computeAttemptResult`, `:2303`) is "nothing" as before; Height sets it explicitly.
- `withReasons` does not repeat a code and never mutates its input; the caps keep their original confidence rules.
- `finishWhyCode` maps an unknown reason to `FINISH_WHY_UNKNOWN`, never throws.
- `syncAttemptText`: `reasons` is cut at 20 (the server limit), `method` and `audit` keep their English text for an older server, `valid` is null-safe; the backend stores `reasons` and the extra audit keys (checked in `main.py:195-199`). The audit list has no cap, as before.
- Pilot CSV: columns and docs agree (`PILOT.md`), cells go through the existing quoting and formula defusing, `agreement.mjs` reads either file.
- KI-008: `#liveRepCount` is `role="status"` `aria-live="polite"`, written only when the text changes.
- `sw.js` lists the three new modules and the cache is raised to v16.

## Verdict
**CHANGES REQUIRED** (0 BLOCKER, 2 MAJOR, 10 MINOR, 4 NIT). Fix M1 and M2, and take m1 to m4 in the same round; the measurement logic itself is approved.

---

# Round 2 (commit 14bccc9 on 6491be1)

Method: read `git diff 6491be1..14bccc9` (code, tests, docs); ran `npm run verify` myself (exit 0: 864 Vitest in 57 files, tsc, eslint, hygiene, `matrix check passed`, backend 106 passed, coverage 97 %); read the cited source lines; ran the real `migrate.js` on hand-built old records; ran mutation checks on a scratch copy of the page and tests (outside the repo, nothing in the worktree changed). No video or photo was opened; all data is synthetic.

## Round-1 findings, one by one

**M1 (matrix rows, citations): FIXED for every row the review listed.** 29 cited lines checked against the code, all hold the code the row names: `index.html` 3133 (`buildSyncBatch`), 5234 (`durationState`), 5142 (`applyShortClip`), 3373 (`fmtV`), 2442 (`SITREACH_KNEES`), 2057 (`kneeOk`), 2437 (`kneeUpCount`), 2286 (`sitReachBestHold`), 2430 (`SITREACH_HOLD_NOT_HELD`), 2137, 2815 (`NOT_SIDE_ON`), 2800 (`VJ_RUNUP`), 2919-2920 (`stepBackCm`), 566 (shuttle test, K-8.4), 2520 (`SHUTTLE_LINES_UNVERIFIED`), 4870 (`time_up`), 5381 (report-card table), 5479-5481 (PDF head and foot), 2310/2316 (`computeAttemptResult`/`Core`), 710 (GPU/CPU delegate loop, CN-8.2.1), 5457 and 5504 (data wording, U-RPT.11), 482 (`KNEE_AMBER_DEG` import), 470 and 466 (splash text, S-I18N.1), 5696/5719/5185 (S-I18N.2 evidence); `situpCounter.js` 24, 142, 243, 244, 245, 262; `situps.js` 81. Statuses: only S-I18N.3 moved (Missing to Partly), and its evidence is true (a test fails on a catalogue code without Devanagari Hindi; scope stated). No row went to Done. The wording I called untrue is replaced. The note in `matrix.mjs` and `TIERS.md` is accurate. The row texts of S-ERR.3, S-CONST.1, K-9.10 match the code. See m-R2-1 for what this does not cover.

**M2 (height scale, off-wall, posture): FIXED.** `parseAuditLine` returns the four lines. I ran a record with `scale: sticky note 150 cm`, `off-wall -12 cm`, posture phrase: the migrated audit holds `AUDIT_HEIGHT`, `AUDIT_HEIGHT_SCALE {scale}`, `AUDIT_HEIGHT_OFF_WALL {cm:-12}` and `AUDIT_HEIGHT_POSTURE_UNVERIFIED {valid:false}`, `valid` from the old line. Capture groups checked by hand (1 h, 2 dist, 3 px, 4 cm/px, 5 vertex, 6 scale, 7 off-wall, 8 spread, 9 posture, 10 build): correct. The base scorer writes off-wall with `toFixed(0)` (base `index.html:2371`), so `-?\d+` reads every value it could write. I also checked the base writes spread with ONE decimal: an old amber height whose text says "spread 3.5" gets `LEGACY_TEXT`, not an invented `HEIGHT_SPREAD` (ran it: correct, no reason invented); "3.6" gets `HEIGHT_SPREAD`; a green one gets none.

**m1 (guard per record): FIXED.** I ran `audit:[null]` on a result, on a history entry (`4:q#1`), `results:{k:5}`, `results:{k:null}`: the state comes back, the odd records are kept with `legacy.error`, reasons `LEGACY_TEXT` unless green, `onError` called with `{key, message}` (key like `1:x`, no names), and a second `migrateState` returns the same object. The page logs `MIGRATE_RESULT_FAILED`. The `catch { return old }` in `keepAsLegacy` is not empty and the error was already reported by `migrateOne`.

**m2 (copy of the old state): FIXED, and the cap is sound.** `legacyBackupDecision` checked: 600 000 chars is kept, 600 001 is `too-large`, schema 2 and null are `not-needed`. The write is one synchronous `setItem` of at most 600 000 characters, inside `try/catch` with `MIGRATE_BACKUP_FAILED`, done once (not over an existing key) and before the first `persist()`, so it cannot block start-up for more than a few ms and cannot fill the store (the live state is at most that size, the copy at most that size; the only other keys are `sai_trackref_*`; a refused write is logged and the app goes on). Residual risk, not blocking: `persist()` at `index.html:625` is still an unguarded `setItem`, so on a phone whose storage is nearly full the extra copy could be what makes it throw; that gap is pre-existing, see m-R2-5. The 600 000 value is own design and is declared as such in TUNABLES (not an invented accuracy number).

**m3 (named constants): FIXED.** `src/measure/bands.js` holds 12 constants with a source comment each and a `TUNABLES.md` row each ("Result bands", all own design, tune from pilot; no rationale invented). I grepped `index.html`: no bare `3.5`, `10`, `5.0`, `40`, `45`, `6`, `1.5`, `0.65`, `1.05`, `25`, `-12` remains in a band or reason (the other matches are unrelated pixel code). `crossCheckAgrees` and `travelAgrees` are the single predicate for band and reason. `migrate.js` imports the same constants and the sit-up angles from `situpCounter.js`. Values equal the round-1 literals one by one: no band changed.

**m4 (boundary tests): FIXED, with two gaps (m-R2-2, m-R2-3).** I mutated the page and `bands.js` in a scratch copy: `spread <` (killed), `roll <` (killed), `valid` spread `<` (killed), `gaps <` (killed), `ratio >` (killed, 2 tests), ball frame `>=` (killed), `crossCheckAgrees <` (killed), `travelAgrees >` (killed).

**m5 (rounding): FIXED; band never decided on the rounded value in the code.** Read every call: `ceilTo`/`floorTo` appear only as params of `rsn(...)`; every band (`band`, `valid`, `good`, `crossOk`, `travelOk`, `amber`) reads the raw number. Hand check: spread 3.504 -> `ceilTo` 3.51 (reads "3.51 cm, over the 3.5 cm"); `floorTo(9.996,2)` 9.99 ("9.99 s recorded, under the 10 s minimum"); `floorTo(1.4999,2)` 1.49; 3.5 exactly stays 3.5 and is green so no reason is made. The 12-significant-digit guard means a float error below 1e-12 of the limit that the band calls "over" would read "3.5 over 3.5": documented in `numeric.js`, practically unreachable, no action. But see m-R2-2: the test does not prove the band is not rounded.

**N2 (Hindi marks): FIXED.** 16 codes marked `NEW-HI`; the counts for the native reviewer (नतीजा against परिणाम, cm against सेमी) are useful and unchanged wording is right: that is a KI-005 task.

**Regression check: no band or measured value changed.** The diff of `index.html` changes conditions only by replacing literals with constants of equal value, and `crossOk`/`travelAgrees` by predicates with the same expression (`<= 25 && >= -12`; `>= 0.65*t && <= 1.05*t`). `limits.js` changes only `floorTo` on the stored seconds. Verify green.

## Findings (round 2)

### BLOCKER
None.

### MAJOR
None.

### MINOR

**m-R2-1. `docs/matrix/requirements.json`: about 300 rows not touched by this job still cite stale `index.html` lines (CN-6.3.7 `:566`, CN-6.5.3 `:566`, K-4.4 `:2542`, K-8.5/K-8.7 `:2476`, CN-2.ACC-HEIGHT `:2321`, CN-5.8-SPLITS `:2479`, R-C03, and so on).** Of 427 `index.html:line` citations in rows this job did not edit, 410 point at a line whose text differs from the base commit's text at that line. Spot checks show they were mostly wrong at the base already (the check never caught it), and this job moved more lines. The round-1 fix asked for the listed rows and a check or a note; the rows and the note are done. But the matrix is evaluator evidence and its code column is now unreliable outside the rows this job covers. Fix expected (follow-up task, not for this merge): give each citation an anchor (function or code name) and have `matrix check` fail when the anchor is not found at or near the line, or replace line numbers by `path#symbol`; then re-point all rows once. Schedule before the 9 Dec freeze.

**m-R2-2. `tests/pages/result_reasons_page.test.js` (height edge test, the `const spread = go(h(HEIGHT_GREEN_SPREAD_CM / 2 + 0.0005, 2)).reasons[0]` line, about line 450): it does not prove the band is decided on the unrounded spread.** Mutation: `band = isRung12 && Number(spread.toFixed(2)) <= HEIGHT_GREEN_SPREAD_CM && ...` leaves the suite green (53 of 53). With that change a spread of 3.501 returns `confidence: "GREEN"` with a `HEIGHT_SPREAD` reason, and nothing asserts the confidence on that call (`explained()` is not applied to it). The same kind of mutant on the frame time and on the start ratio was caught, so only height has the hole. Fix expected: assert `confidence` is `"AMBER"` there (use `explained(...)` and `toEqual(["HEIGHT_SPREAD"])` on the 3.501 case as well), so a band taken from the rounded number fails.

**m-R2-3. `SITREACH_MIN_EXCURSION_CM` is not pinned on its edge, though `bands.js` and `TUNABLES.md` say each constant is.** Mutation `excursion <= SITREACH_MIN_EXCURSION_CM` survives (100 of 100 pass). Fix expected: add a case with an excursion of exactly 5.0 cm (accepted) and just under (rejected `SITREACH_SITTING_STILL`), or change the sentence in `bands.js` and TUNABLES to say which constants are pinned.

**m-R2-4. Sit-up `KNEE_OVER` and `SITREACH_KNEES` still show an angle at 0 decimals beside its limit** (`reasons.js`, `{kneeDeg:0}` against `{limit}`), so a knee of 90.4 reads "90 degrees (over 90)". The developer disclosed it. It is the same contradiction m5 removed elsewhere, on a handbook limit. Fix expected: `ceilTo(kneeDeg, 1)` (or two decimals) for the stored param of `KNEE_OVER` in `situpCounter.js:265` and the template; `floorTo` for the 165 limit of `SITREACH_KNEES` at `index.html:2442`. Follow-up task acceptable if it lands before the freeze.

**m-R2-5. The state copy `sai_ios_state_v5_schema1` holds athlete names and ages (including minors) and nothing deletes it.** `docs/Known_Issues.md` KI-009 says to remove it in a later release, but no erase function exists yet, and when one is added it must remove this key too. Fix expected: add one sentence to KI-009 ("any future erase of athlete data must also remove `sai_ios_state_v5_schema1`") and put the removal in the plan of the first release after a real-phone run. Also `persist()` (`index.html:625`) should get a guarded `try/catch` with a bilingual message and a log entry (S-ERR) since the copy takes space; follow-up.

### NIT

- `tests/core/core_round_past.test.js` uses bare `3.5`, `40`, `10`, `5`, `1.5` where the constants from `bands.js` exist; import them so a tuning of a constant moves the test too.
- `docs/Known_Issues.md` KI-009 is dated "3 Dec 2026"; the commit is of 2 Dec.
- `index.html:593` `JSON.parse(rawSaved)` is still unguarded: a corrupt state string stops the app at start-up (pre-existing; one `try/catch` with `logEvent` and a clean start would match the standard).
- N1 dead code is still there (see below).

## The items not done: acceptable as follow-ups?

| Item | Verdict |
|---|---|
| m6 (`calib` with no `cmPerPx` is green, no reason) | Acceptable. `usableCalibration` returns null unless `calibrationState` is "ok", so the page does not normally pass a `calib` without a scale; the broad-jump path is unchanged from base. A band change needs the owner. Add the "page never passes it" test or comment in the follow-up. Not blocking. |
| m7 (`SITREACH_KNEES` merges bent and lifted) | Acceptable. The code and `foul: true` are right; only the wording quotes an angle that may pass. Needs Hindi review; do it with KI-005. Not blocking. |
| m8 (second foul's rule number not shown in the rep list) | Acceptable. The rule is in the stored `fouls` codes; display only. Not blocking. |
| m9 (golden records from the old scorers) | Acceptable only because the raw old state is now kept (m2) and I checked the old formats against the base source by hand (spread with one decimal, off-wall with `toFixed(0)`). Must be done before the first real-phone migration of pilot data. Not blocking this merge. |
| m10 (LLD, `API_Spec.yaml`, `AuditItem`, backend test) | Acceptable: the backend stores the fields through `extra="allow"` (checked in round 1). Docs drift only. Do it before the freeze; not blocking. |
| N1 (dead code) | Acceptable as a Haiku-sized clean-up ticket (`void amber`, `void _m; void _a`, redundant clause at `migrate.js:35`, unreachable pattern at `:205`, unused `_label`/`_hint`, `handsChecked`). CLAUDE.md says no dead code, so schedule it with the next job. Not blocking. |
| N3 (unrounded floats in stored params) | Acceptable. Storage size only. |
| N4 (`adaptResult` builds a sentence by concatenation) | Acceptable. Move with the Hindi review. |

None of them should block this merge.

## Round-2 verdict

0 BLOCKER, 0 MAJOR, 5 MINOR (m-R2-1 to m-R2-5), 4 NIT. The two MAJOR findings are fixed and verified, the measurement logic is unchanged (constants equal the old literals, bands read raw values), and `npm run verify` is green. Take m-R2-2 and m-R2-3 as one small test commit before or right after the merge, since they are test-only and cheap; m-R2-1, m-R2-4, m-R2-5 as tracked follow-ups before the 9 Dec freeze.

**APPROVED**

---

# Round 3 (diff 744fc7c..ae578c9, answers CTO conditions C1 to C4 and T5)

Scope: correctness of this diff only. `npm run verify` run by me on ae578c9 in the worktree: exit 0 (backend 106 passed, coverage 97 %; Vitest 887 as the developer states). No video or photo opened; the tests use a fake storage and synthetic frames.

## Summary of the checks

| Item | Result |
|---|---|
| C1 order and fail-closed (`index.html` `removeAthlete`) | The copy is dropped first, before the recordings and before any state change. If the drop throws, or leaves the copy in place (`dropLegacyBackup` re-reads the key), the function returns with a bilingual toast and nothing is removed: athlete, results, recordings and copy all stay (test proves each). The log carries only `{why}` or the error message, no athlete data (test greps the names). Correct. Residual cases are findings m-R3-1 and M-R3-3 below. |
| C1 "withdrawal tombstones" | The live page does not use `src/storage/stateStore.js` (no import in `index.html`; it is only cached in `sw.js`), so there are no tombstones on this path and nothing to order against. Noted as m-R3-4 for the day `stateStore` is wired in. |
| C2 `saveState` retry-once | Logic is right: first `setItem` fails, drop the copy, retry once; no copy, a copy that cannot be deleted, and a retry that fails all return `{ok:false}` with the error and never throw. A save that worked after the drop logs only `MIGRATE_BACKUP_DROPPED` and shows nothing. Unit and page tests cover each branch. |
| C2 no render/persist loop | `persist()` sets `VW.toast` directly and calls nothing that renders, so there is no loop. `toast()` still calls `render()` then `persist()`, and a failing save there only reassigns `VW.toast` (no recursion). I found no other loop. |
| C2 `STATE_SAVE_FAILED` once per run | `createSaveWatch`: first failure logs, later failures do not, an `ok` resets (`failing=false`, `toldAt=-Infinity`). Correct and tested. |
| C2 30 s throttle | Arithmetic is right (`nowMs - toldAt >= 30 000`). But it throttles only when the message is set, not when it is shown or cleared: see M-R3-2. |
| C2 capture-screen exclusion | `render()` returns into `renderCapture` before the toast markup is built, so the toast is not drawn during a recording (the developer says so). The 30 s window is nevertheless consumed by a failure that happens during capture. It is shown on the next redraw only because the toast is never cleared (M-R3-2); if M-R3-2 is fixed the exclusion needs its own handling. |
| T5 (copy only when a schema-1 result exists) | Correct. `legacyBackupDecision` returns `"not-needed"` unless some result is an object that is not `isStructured`; `"too-large"` is judged only after that. `migrateState` only changes `results` and `resultSchema`, so a state with no result to migrate loses nothing without the copy. Tests cover no results, empty, missing key, already structured, non-objects, one schema-1 result, and too-large-but-nothing-to-migrate. |
| C3 mutants, re-run by me | Scratch copy outside the repo (`.../scratchpad/mut`, `node_modules` symlinked, repo untouched). Mutant 1, `excursion <= SITREACH_MIN_EXCURSION_CM` in place of `<`: `tests/pages/result_reasons_page.test.js` fails on the new sit-and-reach boundary test (1 failed, 53 passed). Mutant 2, band decided on `Number(spread.toFixed(2)) <= HEIGHT_GREEN_SPREAD_CM`: fails on the height boundary test (1 failed, 53 passed). Both killed, as claimed. The two new assertions are real: 3.501 cm gives `AMBER` with exactly `["HEIGHT_SPREAD"]`; 5.0 cm is accepted, 4.99 cm is `SITREACH_SITTING_STILL` with `minCm` 5. Hand check: reach list is -20 for 40 frames then `-20+5` for 40, so excursion is 5.0 and `5 < 5` is false, accepted; at 4.99 it is rejected. Correct. |
| C4 evidence | Judged below. |

## Findings

### M-R3-1 (MAJOR) `persist()` now hides a failed save from `commitResult`, so a recording can be released with its result only in memory
`index.html:628-633` (`persist`), `index.html:5189` (caller), `src/storage/attemptStore.js:101-104` (`commitResult`).
`commitResult` runs the callback `() => { state.results[key] = ...; persist(); }` and, only if it returns, deletes the recording journal ("only after it returns is the journal removed"). Before this round a full storage made `persist()` throw, the journal stayed, and recovery at the next start kept the video as an uncounted recording. Now `persist()` swallows the failure, so the journal is deleted although the result exists only in `state` in memory. If the app is killed or the page reloaded while storage is still full, the result is gone, the journal that would have recovered the video is gone, and the screen said "saved". The catch at `:5190` ("the result is counted and saved") is then false. Integrity must fail closed (CLAUDE.md).
Fix: make `persist()` return `r.ok`. In the `commitResult` callback write `if (!persist()) throw new Error("state not saved");` so the journal is kept and the existing `JOURNAL_CLOSE_FAILED` path logs it; correct the comment at `:5190`; and tell the assessor that the attempt is not saved (a bilingual message, not only the storage-full banner). Regression test first: through the page's own code, a storage that always throws, `commitResult` must reject and the journal must remain.

### M-R3-2 (MAJOR) The storage-full toast is never cleared, stays after the storage recovers, and the 30 s throttle does not do what the docs say
`index.html:632` and `:5603`, `toast()` at `:5632`.
`VW.toast` is nulled only by the timer inside `toast()`. `persist()` sets it with no timer, so once set it is redrawn on every non-capture render (and replays the `pop` animation each time), with no dismiss. It is not cleared when saves work again (`note(true)` resets the watch but not `VW.toast`), so after the assessor frees space the screen still says "nothing more is saved until then". Which message survives also depends on whether an earlier `toast()` timer happens to be pending. TUNABLES and the developer file describe "at most every 30 s"; in effect it is "forever until some other toast". The test hides this: `tests/storage/state_save.test.js` ("after a failure that is over...") sets `ctx.VW.toast = null` by hand.
Fix: use a flag, not the one-shot toast. `persist()` sets `VW.saveFailed = !r.ok` on every call; `render()` draws a banner (bilingual, `role="status"`) while the flag is true and nothing when it is false. Then the throttle and `toldAt` are not needed for display (keep `createSaveWatch` for the log only, or delete the tell part and its TUNABLES row). The banner must also show on leaving the capture screen. Tests: flag true while failing, false after the first successful save without any manual reset, banner text in both languages, banner not built on the capture route and present on the next route.

### M-R3-3 (MAJOR) `removeAthlete` tells the user "removed" when the final save failed
`index.html:5621-5622`.
After the athlete is filtered out of `state`, `persist()` is called and the result ignored, then `toast(a.name + " removed")`. If that save fails, `persist()` sets the storage-full message, which `toast()` immediately overwrites with "removed" (`toast()` sets `VW.toast = msg; render()`, and the second `persist()` within 30 s does not tell again). The phone then holds the athlete's full data in `sai_ios_state_v5` while the screen says removed. That breaks the confirm text and CN-7.1.2 (withdrawal fails closed). It is unlikely (the state is smaller after the removal and the copy has just been dropped), but it is exactly the case the withdrawal rule exists for. Same root cause as M-R3-1.
Fix: with `persist()` returning `ok`, `if (!persist()) return toast(t("Could not save the removal, the athlete is still stored on this phone", "हटाना सहेजा नहीं जा सका, एथलीट अब भी इस फ़ोन पर है"));` and log it. Test: storage that fails only the post-removal save; the athlete must not be reported as removed.

### m-R3-1 (MINOR) The toast "nothing was removed" is untrue when the copy was dropped and the recordings then fail
`index.html:5614-5615`. If `dropLegacyBackup` succeeded and `VDB.removeFor` throws, the function returns with "...so nothing was removed". State is consistent (athlete, results, videos intact; only the temporary copy is gone) and the user is told to retry, which is safe, but the sentence is not exact. No test covers this order.
Fix: add a test for "drop works, `VDB.removeFor` throws": athlete and results stay, one toast, copy gone, `MIGRATE_BACKUP_DROPPED` logged. Either reword the sentence ("the athlete was not removed") or leave it and note it in KI-009.

### m-R3-2 (MINOR) Tests that cannot fail or that hide behaviour
- `tests/storage/state_save.test.js` "C1: the toast has Hindi too": `const mods = await moduleGlobals(); ... expect(mods).toBeTruthy();` asserts nothing about the claim; remove both lines.
- "C2: persist() ... tells the user once" pins `Date.now` at 1000, so it never exercises the 30 s window; `createSaveWatch` alone does. Once M-R3-2 is fixed, replace it with the flag tests above.
- No page-level test for `persist()` on the capture route, none for `persist()` returning a value (M-R3-1, M-R3-3).

### m-R3-3 (MINOR) `STATE_SAVE_FAILED` re-serialises the state
`index.html:631`: `chars: JSON.stringify(state).length` stringifies the whole state a second time (one run of failures, so only once). Use `json.length` from `saveState`'s input by passing it back in the result, or build `json` once in `persist()` and reuse it.

### m-R3-4 (MINOR, informational) Tombstones
`src/storage/stateStore.js` documents "a withdrawn athlete is recorded as a tombstone BEFORE the record is deleted". It is not used by the page, so C1 has no tombstone path today. When `stateStore` is wired in, `removeAthlete` must write the tombstone and drop the copy before the delete, and the same fail-closed test must be repeated. Add this sentence to KI-009.

### N-R3-1 (NIT) `saveState` re-reads the key after `dropLegacyBackup` already did (`existed && storage.getItem(backupKey) === null`); `dropLegacyBackup(...).ok && existed` is enough.

## C4: is the evidence in 01-developer.md stated honestly?
Yes, with one gap. The table adds up (2+2+6+2+3+2+2+6+3 = 28 tests in 9 specs), runs A and B are both reported with their failures (27/28 and 26/28), the three failures are described with their symptoms, no spec is said to have been changed or loosened (the diff touches no file under `e2e/`, which I checked), and the text says plainly "I cannot say from this that the failures are only environmental" and that the flake rate is about one to two specs in 28. That is the right wording. What it lacks is a baseline: none of the three failing specs was run on `dev-hemanth` without this branch by the developer. The lead's runs supply it for "7 clean reps (hi)" (failed 1 of 3 on `dev-hemanth`, 3 of 3 pass alone on this branch). The symptoms differ between the two observations (developer: "camera access is off" screen; lead: the cue-words assertion), which fits a family of timing flakes in the fake-camera set-up rather than one defect. The `main-path` offline-hi miss (result not yet in the stored state when read) and "hands off the neck (en)" (set slower than wall clock) are plausible under load and the code they exercise (`persist` happy path, `commitResult`) is unchanged in behaviour when storage works; but I note that M-R3-1 changes `persist()` and the `main-path` race is on the stored state, so I would like those two specs to be re-run after the M-R3 fixes. I accept C4 as met for this round: failures disclosed, reruns green, not hidden. Please add the lead's `dev-hemanth` baseline sentence to 01-developer.md.

## Round-3 verdict

0 BLOCKER, 3 MAJOR (M-R3-1 to M-R3-3, all about `persist()` hiding a failed save from the callers that rely on it, and a toast that never clears), 4 MINOR, 1 NIT. C1 (drop first, fail closed), the T5 rule and the C3 boundary tests are correct, and the two mutants I ran are killed. C2 is right inside `stateSave.js` but wrong at the page: it removes the throw that `commitResult` and `removeAthlete` depended on without replacing it with a result they check, and the message it shows cannot be dismissed or withdrawn. Fix M-R3-1 to M-R3-3 with the regression tests written first, then re-run `npm run verify` and the `main-path` and `pose-situps` Playwright specs.

**CHANGES REQUIRED**

---

# Round 4 (diff c7a360b..2a5da41)

Method: read the diff of `index.html`, `stateSave.js`, `state_save.test.js`, TUNABLES, Known_Issues and the matrix; traced the capture handler (`finishRecording`), `commitResult`, `recover` and the start-up recovery; ran `npm run verify` (green, backend 106 passed, coverage 97 %); ran probes and mutants in a scratch copy outside the repo (nothing in the worktree changed); re-checked the matrix re-map by script. No video or photo was opened.

## M-R3-1: result not saved must not be counted. NOT FIXED IN FULL.

### M-R4-1 (MAJOR) `index.html:640-648` (`saveCountedResult`), `index.html:5202-5213` (handler): the unsaved result is still counted in memory, is shown as "Saved", and is saved later without anyone deciding to
`saveCountedResult` sets `state.results[key] = stored` and only then calls `persist()`. When `persist()` is false it throws, but nothing undoes the assignment. I proved this with a probe in the scratch copy (the page's own `saveCountedResult`, storage that always throws):
- after the rejected commit, `state.results["1:height"]` is `{"valid":true,"value":170}` (the result is in memory);
- after `s.failAll = false; persist()` the same result is on disk (`value 170`) while the journal for it is still there.

Trace of what follows from that:
1. The handler logs `RESULT_NOT_SAVED`, then runs `nav("saved", {}, true)`. `SCR.saved` (line 3701) reads `state.results` and draws the sheet titled "Saved" with the value and band. Then the toast says "This result could not be saved ... The video is kept". The athlete sees "Saved 170 cm" for up to 2.2 s next to a toast that says the opposite, and the saved sheet stays after the toast goes.
2. Report cards, the CSV and the sync list are built from `state.results`, so they contain the unsaved result for the rest of the session. The next attempt's `prevHistory` (line 5143) contains it, so the attempt number and the history include an attempt that is not on disk.
3. `render()` calls `persist()` on every redraw (line 5612). The moment any save succeeds (space freed, or the state shrinks) the unsaved result is written to disk with no message. Not a double count: at the next start `hasResult` (line 5805) finds the video key in the state, so the journal is cleaned and the result counted once. If the app is killed before that, the state on disk has no result, the journal is recovered as "unfinished, not counted" (a free retake), also counted at most once.
So no double count after recovery (checked both orders). But KI-009 ("A result that could not be saved is not counted") and the developer's M-R3-1 line are false for the running session, and the assessor/athlete are shown a "Saved" result that can vanish on a kill. This is the same defect as M-R3-1 (a result is claimed that is only in memory), moved from the journal to the screen.
The tests do not see it: the two `saveCountedResult` tests assert the rejection and the journal, never `state.results`; the handler test is three regexes on the source, so the `nav("saved")` that runs on failure is untested.
**Fix:** (a) in `saveCountedResult` take `const before = state.results[key]` first; on a failed `persist()` restore it (`if (before === undefined) delete state.results[key]; else state.results[key] = before;`) before throwing. (b) In the handler, when `notSaved`, do not go to "saved": `stopCamera` is already done, so `nav("cell", {}, true)` as `saveFailed()` does (line 5139), and toast the same bilingual text. (c) Tests: after a failed `saveCountedResult`, `state.results[key]` equals what it was before (both for a new key and for a key with an earlier attempt), and a later good `persist()` writes no such result to the storage; a source check (or a better, behavioural one) that the `notSaved` branch does not call `nav("saved"`. Update the KI-009 sentence only if the behaviour is kept as it is.

## M-R3-2: save-failed banner. Fixed, with one MINOR.
Checked: `persist()` sets `VW.saveFailed = !r.ok` on every call, so it is set on failure and cleared at the first good save (test, and my mutant E "persist returns true always" fails 4 tests). `saveBanner()` is appended after the `if (cam) { renderCapture(root); return; }`, so it is not drawn on the capture screen, and is drawn on the next render (the `saved` screen render persists first, so the flag is current). `persist()` does not call `render()`, so there is no render/persist loop (the removed toast hack is what looped). `VW.saveFailed` is not in the `VW` initialiser, so it is `undefined` until the first `persist()`; harmless (falsy, and `render()` persists first). Bilingual: yes, both sentences via `t(en, hi)`; the Hindi test asserts Devanagari only. Mutant A (banner removed from `render()`) fails the banner test.

### m-R4-1 (MINOR) `index.html:638`: the banner is `position:fixed; top:calc(8px + var(--st)); z-index:41` over the app bar, so it can sit over the back button for as long as saves fail
I cannot check the layout without a screenshot of the app (and I do not open images of people; a screenshot of a screen with no athlete would be fine for the team to take). The risk is that the assessor cannot tap Back while the banner is up, which is exactly the time they need to leave the screen. **Fix:** add `pointer-events:none` to the banner (it is `role="status"`, nothing in it is tappable), or put it in the page flow under the bar; and add a screenshot of the banner on the Narzo to the evidence.

## M-R3-3: `removeAthlete` final persist check. Fixed, with a NIT.
The check is in place after the in-memory removal, the log entry has no personal data (`{}`), the toast is exact and bilingual, and the test and the mutant check cover it (my mutant E also fails it). The limit the developer states (the athlete is gone from memory and the recordings are deleted when this happens) is real and truthfully worded.

### N-R4-1 (NIT) `index.html:5642`: "the athlete is still stored on this phone" is true only until the next successful save
`toast()` calls `render()`, which calls `persist()` again; if that save works, the removal is on disk and the message was wrong a moment after it was shown. Say "may still be stored" / the Hindi equivalent, or leave and accept. Not a blocker.

## m-R3-1: refusal messages. Fixed.
"so the athlete was not removed" in both languages; the new test (copy dropped, `VDB.removeFor` throws) asserts the exact toast, the athlete and results kept, and `MIGRATE_BACKUP_DROPPED` only.

## m-R3-2: Hindi test. Fixed. The assertion-free test is gone; Hindi tests assert Devanagari and no Latin letters, so they can fail.

## m-R3-3: `chars` is `json.length`. Fixed, and tested (`chars` equals the state's length).

## m-R3-4: KI-009 text for `stateStore`. Fixed (the paragraph is there).

## N-R3-1: `saveState` drop check. Fixed in the code, but the test does not pin it
### m-R4-2 (MINOR) `tests/storage/state_save.test.js` (`saveState` tests): mutant `const dropped = drop.existed;` (ignoring `drop.ok`) survives (28 of 28 pass)
With a copy that cannot be deleted, `dropLegacyBackup` returns `{ok:false, existed:true}`; the mutant then retries the write although the copy is still there, and reports `droppedBackup: true` if the retry works. The existing "copy cannot be deleted" test passes under the mutant only because its storage stays full on the retry. **Fix:** add a test with a storage whose `removeItem` throws and whose first `setItem` fails but the second would succeed: `saveState` must return `{ok:false, droppedBackup:false}` and not have written the state.

## Recovery at the next start (the path M-R3-1 relies on)
### m-R4-3 (MINOR) `index.html:5810-5812` (existing code, now load-bearing): `persist()` is called and its result ignored, then `closeRecovered` removes the journal
If the save of `state.recoveredRecordings` fails (storage still full, which is the situation that made the journal stay), the journal is closed anyway, so the video stays in IndexedDB but nothing refers to it and the toast says it was recovered. It is not lost (the video is still there and a withdrawal removes it by athlete id) but it can no longer be found from the app. **Fix:** `if (!persist()) { logEvent("error", "RECOVERY_NOT_SAVED", {}); return; }` before the `closeRecovered` loop, so the journals stay for the next start; add a test. The code is older than this branch, so this is not a regression; it is listed because the new `RESULT_NOT_SAVED` path depends on it.

## Housekeeping checks
- `SAVE_TELL_AGAIN_MS`: no reference left anywhere outside `docs/reviews/` (grep over the repo, excluding node_modules, .git and test-results; the tests import only `dropLegacyBackup`, `saveState`, `createSaveWatch`). The TUNABLES section "Saving the state" is gone with it, nothing else in TUNABLES pointed at it. Old review text and the developer's round-3 section still mention it, which is fine as history (and the developer marks it superseded).
- Matrix re-map (check 15), by script on the two commits: for every `code`/`tests` citation of `index.html` that changed between c7a360b and 2a5da41 I compared the text of the old line in the old file with the text of the new line in the new file. 367 citations moved (the developer's number is right), 0 point at a different line of text. The only edited cells are the `tests` titles of CN-7.1.2, U-DP.3 and S-ERR.3, and they match real test titles. One citation that this diff made stale was missed:
### N-R4-2 (NIT) `docs/matrix/requirements.json`, row S-ERR.2: `index.html:5192` was the line `if (shortClip) toast(...)`; the diff changed that line to `else if (shortClip) toast(...)` so the text-based re-map could not find it, and 5192 now points to the `signDeclaration` input. It is now at line 5211. **Fix:** change the citation to 5211 and run `npm run matrix`.
- Standards: no empty catch blocks added; the new log codes (`RESULT_NOT_SAVED`, `ATHLETE_REMOVAL_NOT_SAVED`) carry no personal data; both new user messages are bilingual; no network call, no footage read.
- Mutants I ran (scratch copy): A banner not rendered, killed; B `saveState` ignores `drop.ok`, SURVIVED (m-R4-2); E `persist()` returns `true` always, killed (4 tests); F an equivalent rewrite of the flag, correctly survives. The developer's four mutants I did not repeat.

## Round-4 verdict

0 BLOCKER, 1 MAJOR (M-R4-1: the result whose save failed is still counted in memory and shown as "Saved"), 3 MINOR (m-R4-1 banner can cover Back, m-R4-2 surviving mutant, m-R4-3 recovery ignores a failed save), 2 NIT (N-R4-1, N-R4-2). M-R3-2 and M-R3-3 are fixed; M-R3-1 is fixed for the journal (kept, never closed on a failed save, no double count after recovery in either order) but not for the screen and the in-memory state, which is what the finding was about.

**CHANGES REQUIRED**


# Round 5 (diff 90923a2..5236a13)

Method: read the diff of `index.html`, `tests/storage/state_save.test.js`, Known_Issues and the matrix; traced `finishRecording` from the start to every exit, `commitResult`, `saveManual`, the cancel button, and every write to `state.results` in the page (grep: lines 646, 648, 3721, 5653 only); ran `npm run verify` (green: 903 Vitest in 58 files, `matrix check passed`, backend 106 passed); ran five mutants in a scratch copy outside the repo (`.../scratchpad/r5`, `index.html` restored after each; nothing in the worktree changed); re-checked the matrix re-map by script. No video or photo was opened.

## M-R4-1 (rollback in `saveCountedResult`): fixed
- `index.html:643-652`: `had`/`before` are read before the assignment; on a failed `persist()` a new key is deleted and an earlier attempt is put back as the same object; the throw comes after. `commitResult` calls `commit()` first and deletes the journal only after it returns, so a throwing commit leaves the journal in place (checked in `attemptStore.js:101-104`). `prevHistory`/`newHistory` are built in the handler as new arrays, so no earlier attempt object is mutated; `stored` is a fresh object. If `commit()` works and only the journal deletion fails, `countAttempt` returns false (saved): correct, the result is on disk.
- Other places that change state before a save: `state.results` is written only at 646/648 (this function), 3721 (`saveManual`, see m-R5-1), 5653 (`removeAthlete`, already checked). There is no separate counters, progress or `attemptsHistory` structure: report cards, the CSV, "next up" and the saved sheet all derive from `state.results` (3111, 3193, 3729), so the rollback covers them. The journal is only written by `beginRecord`/`finalizeRecord` before the commit and is left alone on failure.
- Mutant M5 (rollback always deletes, never restores) is killed by the "EARLIER attempt, same object" test; mutant "rollback line removed" the developer reported I did not repeat.

## Extraction (`countAttempt`, `showCounted`): behaviour kept; call sites are NOT pinned
- Read against the round-4 code: the saved path is `await saveCountedResult(...)` then `nav("saved", {}, true)`, as before; the short-clip toast text, condition and the `minSeconds(test.key)` argument are the same; the `JOURNAL_CLOSE_FAILED` branch still counts as saved; on `STATE_NOT_SAVED` the log code is the same. The only behaviour change is the intended one (cell screen instead of saved screen when not saved, with the toast).
- `finishRecording` has one place where an attempt is counted (line 5228-5229). The other exits do not count: `finishedOnce` return, `saveFailed(e)` (video could not be kept; goes to the cell screen as before), the cancel button (`discardRecording`), `beginRecord` failure (`saveFailed`). A signing failure does not stop counting (declaration marked UNSIGNED), as before. The camera is already stopped at the top of `finishRecording`, so `nav("cell")` needs no `stopCamera()`. So the structure is right.
- But nothing tests the two lines. I ran these mutants on the page (all of `tests/storage/state_save.test.js`, 37 tests):
  - M1 `showCounted(false, shortClip, test.key)` in the handler (always the saved screen): **SURVIVES**, 37 of 37 pass.
  - M3 `const notSaved = countAttempt(...)` (the `await` dropped, so a Promise, always truthy): **SURVIVES**, 37 of 37 pass.
  - Killed: M2 recovery without `return` after `RECOVERY_NOT_SAVED` (1 test); M4 `countAttempt` returning false on `STATE_NOT_SAVED` (1 test); M5 above (1 test).
  M1 is the exact M-R4-1 symptom coming back with a green suite. M3 would very likely be caught by `camera-sprint` (the saved screen would not show the time), but M1 can only be caught by a test that makes the storage fail, and no Playwright spec does.

### M-R5-1 (MAJOR) `ios/iphone-pwa/index.html:5228-5229` (`finishRecording`): the wiring that decides "saved screen or cell screen" is covered by no test; mutants M1 and M3 survive
This is the part of M-R4-1 that the user sees (fix (b) of round 4), and it was wrong in rounds 3 and 4. The functions it calls are well tested; the two lines that connect them are not, and `showCounted(notSaved, shortClip, test.key)` takes three positional arguments, so a swap or an omission compiles and passes everything.
On the question asked (is the gap acceptable, or is a Playwright test needed now): **it needs a Playwright test now, not a note in KI-009.** The scaffold already exists: `e2e/tests/camera-sprint.spec.mjs` records the fake 30 m clip with the test keystore and reads the stored state. It is a small change, not a new harness.
**Fix:** add `e2e/tests/save-failed.spec.mjs` (English only is enough; Hindi text is covered by the state test) built on camera-sprint:
1. `page.addInitScript` that wraps `Storage.prototype.setItem` and throws a `QuotaExceededError` for key `sai_ios_state_v5` whenever `window.__failSave` is true (and for the `..._schema1` key too if present).
2. Start the capture as in camera-sprint, tick the declarations, then set `window.__failSave = true` just before the click on `#btnRecToggle` (the camera-sprint wait for the marker square stays).
3. After `#btnRecToggle` is gone, assert: the cell screen, not the saved sheet (no `[aria-label="Saved"]` dialog, no `.saved-wrap`); the toast text "could not be saved on this phone" is on the page; with `__failSave` still true, `localStorage` has no `1:sprint_30m` in the state it holds (read the last good value); the recording journal is still in IndexedDB (`journalKey` of the recording, key prefix `v:1:sprint_30m:`) and the video is there.
4. Set `__failSave = false`, reload, assert the "unfinished recording(s) found" toast, that `recoveredRecordings` has the key, that the journal is gone, and that `results` has no `1:sprint_30m` (not counted, not double counted).
Then run it three times in a row on this branch and report the three runs, and run the mutants M1 and M3 against it by hand and say both fail it.
Cheap addition that stays in Vitest and closes M1 and M3 on their own (as a second layer, not a replacement): a source test that takes the text of `finishRecording` and asserts it contains `await countAttempt(recKey, key,` and `showCounted(notSaved, shortClip, test.key)` and does not contain `nav("saved"`.

## M-R3-1 recovery (`recoverUnfinishedRecordings`): fixed
- Journals are closed only after `persist()` is true (index.html:5826-5830); on false: `RECOVERY_NOT_SAVED` is logged with a count (no personal data), no `RECORDINGS_RECOVERED`, no toast, journals stay. The banner (from `persist()`) is the user-visible signal. Mutant M2 (return removed) is killed.
- No double count: `recover()` lists a video as "not counted" only when `hasResult` is false; after a rolled-back failure the state has no such result, so the journal is recovered once and the video is listed once. `known` (a set of keys) stops a second entry for the same key if the journals stay and a later start recovers them again (the toast then repeats, which is honest: they were not closed).
- Wrapped in the same `try/catch` with `RECOVERY_FAILED`, so the unhandled-promise risk of the old IIFE is not worse; the call `recoverUnfinishedRecordings();` is at the same place (after `render()`), a function declaration so hoisting is not an issue.
### N-R5-1 (NIT) `index.html:5827`: `state.recoveredRecordings` is extended in memory before `persist()` and not put back when it fails
Same class as M-R4-1 but harmless: the list only states a fact (the video exists and was not counted), it is idempotent by key, and a later good save writes a true statement. Say so in a comment, or restore the list; no test needed.

## m-R4-1 banner `pointer-events:none`: fixed in the code
The style is there (`index.html:638`) and the test checks the markup string. This proves only that the style is present, not that the Back button works under it (a Playwright check of a tap through the banner would, but the layout of a fixed banner over the bar is a visual matter). The Narzo screenshot of a screen with no athlete is still a human task and is still open; I do not count it against this round, but it stays on the release checklist. Note the banner now hides the app-bar title under it while the save fails; accepted.

## m-R4-2 mutant: fixed. The new test fails with `const dropped = drop.existed;` (the developer's result; the test logic is right: first `setItem` throws, second would work, the assertion `[false, false, 1, null]` can fail on each element). I did not repeat it.

## N-R4-1, N-R4-2: fixed
"may still be stored" in both languages and in the test. Matrix re-map by script (old file at 90923a2 against new file at 5236a13, every `index.html:N` citation in `docs/matrix/requirements.json`): 469 citations compared, 367 moved, 366 of them point to a line with the same text; the one that differs is S-ERR.2's `5192` -> `672`, which is the intended re-point and now lands on `if (shortClip) toast(...)` in `showCounted`. Two further citations in the evidence text of row 564 (`index.html:5696`, `:5185`) already point at other lines than they describe; they were not touched by this job (numbers unchanged), so they are the known stale set (T1), not a regression.

## Other findings
### m-R5-1 (MINOR) `index.html:3721` (`saveManual`) and `Known_Issues.md` KI-009: the same defect for a manual result, and KI-009 states the rule too broadly
`saveManual` sets `state.results[key] = entry`, goes to the session screen and toasts "Saved ..." without looking at `persist()`. With a full storage the toast says "Saved" (the banner shows only because `toast()` redraws and `persist()` fails), and the entry stays in memory until some later save writes it. KI-009 says "A result that could not be saved is not counted" with no limit, which is false for this path. It was not changed in this diff and the stakes are lower (no video, no journal; the banner is up), so MINOR.
**Fix:** either apply the same pattern (snapshot, `if (!persist()) { restore; return toast(<bilingual "not saved">) }`, with a test and a matrix row) or, if the owner prefers to leave it, add one sentence to KI-009 stating that a manual entry is still kept in memory and shown as "Saved" when the save fails, and open a task for it.
### N-R5-2 (NIT) `index.html:626`: the comment names `commitAttemptResult`, which does not exist; the function is `saveCountedResult`. Fix the name.
### N-R5-3 (NIT) `tests/storage/state_save.test.js` (the CSV test): `expect(JSON.stringify(rows())).not.toContain("22")` can match a date or build text by accident. The length check next to it is the real assertion; either use a value that cannot occur elsewhere (for example `22.5`) or drop the string check.

## Round-5 verdict

0 BLOCKER, 1 MAJOR (M-R5-1: the handler wiring of the saved-or-cell-screen decision is tested nowhere; mutants M1 and M3 survive; a Playwright test is needed now), 1 MINOR (m-R5-1 manual entry reports "Saved" on a failed save, KI-009 too broad), 3 NIT (N-R5-1, N-R5-2, N-R5-3). M-R4-1 as the developer fixed it (the rollback, the extraction, the screen choice, the recovery rule, the banner click-through, the exact message, the surviving mutant, the matrix citation) is correct in the code: I found no behaviour change in the saved path or the short-clip toast, no double count and no other place where state is changed before a save and left behind. What is missing is the proof that the real handler uses it.

**CHANGES REQUIRED**

---

# Round 6 (diff `ad8b032..82adc8f`)

Method: read the diff and the functions it touches (`persist`, `saveCountedResult`, `countAttempt`, `showCounted`, `finishRecording`, `storeManualEntry`, `saveManual`); ran `npm run verify` in the worktree (exit 0: 58 files, 907 Vitest, hygiene, `matrix check passed`, backend 106 passed); copied `82adc8f` with `git archive` to a scratch directory (`.../scratchpad/copy`, node_modules linked) and ran the spec and the mutants there only. The job worktree was not edited by me. No video or photo opened; the spec uses the synthetic clip of `tools/fixtures/fake_camera.mjs` (a block on a textured background).

## What I ran
- `save-failed.spec.mjs` unmodified, 3 runs in a row in the scratch copy: 2 of 2 passed each time (about 22-27 s).
- M1 (`showCounted(false, shortClip, test.key)`): spec test 2 FAILS (`could not be saved on this phone` not found); Vitest source check FAILS. Test 1 passes, as the developer said.
- M3 (`const notSaved = countAttempt(` without `await`): spec test 2 PASSES (a Promise is truthy, which also reads as "not saved"), spec test 1 FAILS (the saved sheet is not shown); Vitest source check FAILS. So M1 and M3 are each killed by the spec and by Vitest; the two-test design is needed and correct. Confirmed.
- Extra mutant, rollback line of `saveCountedResult` removed: Vitest 5 failures; **the Playwright spec still passes 2 of 2** (see m-R6-1).
- Extra mutant, rollback line of `storeManualEntry` removed: Vitest `m-R5-1: a manual entry whose save failed is put back...` FAILS.
- Scratch `index.html` restored after each mutant (`diff` against the saved original empty).
- Matrix: every `index.html:N` citation in `docs/matrix/requirements.json` compared between `ad8b032` and `82adc8f` (469 against 469): 178 moved, all 178 land on a line with the same text, 0 differ.
- Other specs: `git diff ad8b032..82adc8f -- e2e` is one new file, 102 added lines, no deletions. No spec weakened, skipped or changed.

## Findings

### m-R6-1 (MINOR, follow-up) `e2e/tests/save-failed.spec.mjs:86-89`: the "nothing counted" assertions cannot see the in-memory rollback
While `__failSave` is true the storage rejects every state write, so `Object.keys(state.results) == []` would hold with or without the rollback. The only thing that would expose a missing rollback is some later `persist()` writing the leftover in-memory result; `render()` calls `persist()`, and the toast's own 2.2 s re-render happens during the fail window, so after `__failSave=false` and the immediate `reload()` the result is not reliably written. I removed the rollback line: the spec still passed. The rollback is therefore proved by Vitest only (5 tests fail on that mutant), not by the spec, and the spec header and `E2E-001.md` ("nothing in the stored state holds the result") say slightly more than the spec shows for that point.
Fix expected (follow-up, does not block): after `__failSave = false` and before `reload()`, force one save the way a user would (for example click the language toggle, or call a UI action that runs `render()`), then read `STATE_KEY` and assert `results` is empty; that turns the spec into proof of the rollback. Or reword the header and E2E-001 to say the rollback is covered by `state_save.test.js`.

### n-R6-1 (NIT, follow-up) `save-failed.spec.mjs:80`: the toast check starts after a 60 s `toHaveCount(0)` poll
`toast()` clears itself after 2200 ms (`index.html:5685`). The poll on `#btnRecToggle` runs at a 1 s interval by then, so the toast may already have used up to 1 s of its life. It passed 3 of 3 here and 3 of 3 for the developer; the margin is about 1.2 s on a loaded machine. Cheaper and safer: wait for the toast first (`expect(page.locator(".toast")).toContainText(...)` with its own timeout) and let the button count follow.

### n-R6-2 (NIT) `save-failed.spec.mjs:5-6, 33`: header and comment say the wrapper is for "the state key"; the test is `startsWith("sai_ios_state_v5")`, which also refuses the `sai_ios_state_v5_schema1` copy. That is what the round-5 request asked for and it hits no other key the page writes (`sai_trackref_*` do not match), but say so in the comment.

### n-R6-3 (NIT) `tests/storage/state_save.test.js` (finishRecording source check): `page.indexOf('document.getElementById("btnCancelCam")', at)` returning -1 would make `slice(at, -1)` take the rest of the file. It then fails the `not.toContain('nav("saved"')` line loudly rather than passing, so it is safe, just confusing. The check matches only the prefix `const notSaved = await countAttempt(recKey, key,` and `showCounted(notSaved, shortClip, test.key);`, so re-wrapping the arguments or comments does not break it; a rename of `notSaved` would, which is acceptable for a guard on this decision.

## Answers to the questions asked
- Deterministic: no `waitForTimeout` or sleeps; every wait is an `expect`/`waitForFunction`/`expect.poll` on a condition, the marker-square wait is the camera-sprint one. Only the toast timing (n-R6-1) has a small margin.
- Synthetic only: yes. `watch.errors` is asserted empty in both tests (QuotaExceeded is caught inside `saveState`, so no page error); the network guard of the fixture applies.
- Wrapper scope: the state key and its `_schema1` copy only (n-R6-2).
- Recovery assertion: after reload it proves the journal gone (`expect.poll` to 0, ordering in `recoverUnfinishedRecordings` is persist then close), `recoveredRecordings == [video key]`, `results == []` read from the real stored state (so not counted, not counted twice), and the video still stored. "No result counted" is proved by that post-reload state; the pre-reload state check is weak for the reason in m-R6-1.
- `storeManualEntry`: snapshot with `hasOwnProperty`, assign, `persist()`, restore as the same object or delete, bilingual toast, returns false; `saveManual` returns before the photo write, the screen change and the "Saved" toast, and `VW.entry` (including `photoBlob`) is untouched, so the assessor can retry. The photo `VDB.put` now comes after the save, so a failed save no longer overwrites the earlier photo at `p:<id>:weight`; if the save works and the put fails it is logged as before (the put was already unawaited). `attemptsHistory` is built from the earlier entry before the call, unchanged. A manual entry for an athlete with an existing result is tested (`1:height` restored `toBe(earlier)`; the `earlier` object really exists in the test seed). There is one caller (`ACT.savemanual`, `index.html:5786`) and `state.results[k] =` is written only in `saveCountedResult` and `storeManualEntry`; the only `delete` is `removeAthlete`, which checks its own `persist()`.
- Measurement behaviour: nothing changed. The page diff is a comment, the new `storeManualEntry`, and the `saveManual` re-ordering; no band, threshold, formula or protocol value is touched. `saveManual` still builds the same entry and the same success path.
- Docs: KI-009 and `E2E-001.md` describe the spec and the M3 limit truthfully (apart from the point in m-R6-1); the matrix citations are correct.

## Round-6 verdict
0 BLOCKER, 0 MAJOR, 1 MINOR (m-R6-1, follow-up: the spec cannot see the rollback), 3 NIT (n-R6-1..3). M-R5-1 is closed: M1 and M3 are each killed by the spec and by the Vitest source check, reproduced by me; m-R5-1 is fixed correctly for the state, the photo ordering and the callers; N-R5-1..3 are done. The follow-ups are not needed for merge.

**APPROVED**
