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
- **CN-8.2.2** (Partly): evidence says "the reason in the method and the audit". It is now `reasons[]` of `{code, params}`; every amber or red result has at least one, proven by `tests/result_reasons_page.test.js` for all nine scorers and the three caps. Add the code files `src/core/reasons.js`, `src/protocol/limits.js`, `src/protocol/videoQuality.js`, and the new test titles. Status stays Partly (pilot comparison still missing).
- **S-ERR.2** (Partly): "10 audit 'detail:' strings are English only" is no longer true (audit lines are catalogue entries with English and Hindi). Update the remaining gaps (sync error text with `e.message`; the short-clip toast is still inline). Cited lines `index.html:5510` and `:5593` are stale.
- **S-ERR.3** (Partly): the job lists it, but the commit adds no logging. Either leave the row unchanged and say in the evidence that this job did not touch it, or add the migration-failure log (m1) and then update it. Do not claim it silently.
- **S-I18N.1** (Partly): same stale "10 audit 'detail:' strings" claim. Remaining English literals: splash, report header. Note that `englishLabel`/`LABELS` are English by design and are only for CSV and sync. Cited `index.html:469`, `:5388` need re-pointing.
- **S-I18N.2** (Partly): "the English-only strings listed under S-I18N.1 are the gap" must change; add that 75 new Hindi strings are model-written and unreviewed (KI-005).
- **S-I18N.3** (Missing, to become Partly): `tests/core_reasons.test.js` ("gives every code ... English AND Hindi, the Hindi in Devanagari", "well-formed placeholders") now fails the build if a catalogue code has no Hindi. It covers the catalogue only, not the other `t(en, hi)` calls. Add the test titles and `src/core/reasons.js`.
- **K-0.9** and **K-10.7**: they describe "the local `mmss` helper that writes the audit and rejection text ... shows 1:60". That helper is gone: `TIME_NOT_REALISTIC_RUN` and `AUDIT_TIMING_RUN` use `{time:mmss}` through `formatMinSec`. Update the evidence and cite `src/core/reasons.js`.
- **CN-6.2.1** (Partly): "audit trail ... tested for sit-ups, not for the other tests" is out of date (all nine scorers are now driven through `computeAttemptResult`); lines `:2368`, `:2292` are stale.
- **K-3.13** (hold shorter than 2 s "rejected as a foul"): now `SITREACH_HOLD_NOT_HELD` with `foul: true`; lines `:2242` and `:2380` are stale (`sitReachBestHold` is at `:2277`, the rejection at `:2421`).
- **K-3.8** and **K-5.4**, **K-4.7**: foul rejections are now catalogue codes (`SITREACH_KNEES`, `BJ_STEPPED_BACK`, `VJ_RUNUP`); say so.
- **K-4.2** (side-on amber "with the reason"): now `NOT_SIDE_ON` with `share`; cited lines `:2074`, `:2542` stale; test titles changed.
- **K-8.4** (shuttle always amber): now reason `SHUTTLE_LINES_UNVERIFIED`; line `:2476` stale; it has no test listed, so add `result_reasons_page.test.js` "shuttle: always amber".
- **K-9.4** and **U-ANS.17** (knee over 90 amber): reason is `KNEE_OVER`; `situpCounter.js:213` is stale.
- **K-9.16** ("listed in the audit"): now `REP_FOUL` lines with `rule` and `fouls` codes; **U-ANS.24**: now `REP_IN_PROGRESS`.
- **K-9.10** / **K-9.17** (live count): add KI-008, the `#liveRepCount` live region (`role=status`, `aria-live=polite`); the e2e now reads it from text.
- **CN-6.1.RC-3** (report card in Hindi and English, "no test"): `tests/result_language_page.test.js` and the pose-situps e2e now check the report card language switch; update evidence and tests (still Partly: no Devanagari font bundled, Hindi unreviewed).
- **CN-6.3.4** (video below 720p capped) and **CN-8.2.1**, **R-C27**, **CN-6.3.1-ENFORCE-MIN**: the reasons are now `VIDEO_BELOW_REQUIRED`, `FRAME_RATE_LOW`/`POSE_ON_CPU`, `SHORT_CLIP`; update wording and test titles (`tests/measure/confidence.test.js`, `tests/protocol/*` were edited).
- **R-C10** (Partly): "the phone-side batch builder has no test": the text part is now `src/export/syncText.js`, tested in `core_migrate.test.js` ("what the sync sends"); `buildSyncBatch` is still untested. The cited `index.html:3105` is now `:3124`.
- **S-PILOT.1** (Done): the results file has `reason_codes` and `reason_labels` instead of `reject_reason`; cite `tests/pilot_csv.test.js`. **S-PILOT.2**: `agreement.mjs` reads `reason_labels` or the old `reject_reason`.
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

**m-R2-2. `tests/result_reasons_page.test.js` (height edge test, the `const spread = go(h(HEIGHT_GREEN_SPREAD_CM / 2 + 0.0005, 2)).reasons[0]` line, about line 450): it does not prove the band is decided on the unrounded spread.** Mutation: `band = isRung12 && Number(spread.toFixed(2)) <= HEIGHT_GREEN_SPREAD_CM && ...` leaves the suite green (53 of 53). With that change a spread of 3.501 returns `confidence: "GREEN"` with a `HEIGHT_SPREAD` reason, and nothing asserts the confidence on that call (`explained()` is not applied to it). The same kind of mutant on the frame time and on the start ratio was caught, so only height has the hole. Fix expected: assert `confidence` is `"AMBER"` there (use `explained(...)` and `toEqual(["HEIGHT_SPREAD"])` on the 3.501 case as well), so a band taken from the rounded number fails.

**m-R2-3. `SITREACH_MIN_EXCURSION_CM` is not pinned on its edge, though `bands.js` and `TUNABLES.md` say each constant is.** Mutation `excursion <= SITREACH_MIN_EXCURSION_CM` survives (100 of 100 pass). Fix expected: add a case with an excursion of exactly 5.0 cm (accepted) and just under (rejected `SITREACH_SITTING_STILL`), or change the sentence in `bands.js` and TUNABLES to say which constants are pinned.

**m-R2-4. Sit-up `KNEE_OVER` and `SITREACH_KNEES` still show an angle at 0 decimals beside its limit** (`reasons.js`, `{kneeDeg:0}` against `{limit}`), so a knee of 90.4 reads "90 degrees (over 90)". The developer disclosed it. It is the same contradiction m5 removed elsewhere, on a handbook limit. Fix expected: `ceilTo(kneeDeg, 1)` (or two decimals) for the stored param of `KNEE_OVER` in `situpCounter.js:265` and the template; `floorTo` for the 165 limit of `SITREACH_KNEES` at `index.html:2442`. Follow-up task acceptable if it lands before the freeze.

**m-R2-5. The state copy `sai_ios_state_v5_schema1` holds athlete names and ages (including minors) and nothing deletes it.** `docs/Known_Issues.md` KI-009 says to remove it in a later release, but no erase function exists yet, and when one is added it must remove this key too. Fix expected: add one sentence to KI-009 ("any future erase of athlete data must also remove `sai_ios_state_v5_schema1`") and put the removal in the plan of the first release after a real-phone run. Also `persist()` (`index.html:625`) should get a guarded `try/catch` with a bilingual message and a log entry (S-ERR) since the copy takes space; follow-up.

### NIT

- `tests/core_round_past.test.js` uses bare `3.5`, `40`, `10`, `5`, `1.5` where the constants from `bands.js` exist; import them so a tuning of a constant moves the test too.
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
| C3 mutants, re-run by me | Scratch copy outside the repo (`.../scratchpad/mut`, `node_modules` symlinked, repo untouched). Mutant 1, `excursion <= SITREACH_MIN_EXCURSION_CM` in place of `<`: `tests/result_reasons_page.test.js` fails on the new sit-and-reach boundary test (1 failed, 53 passed). Mutant 2, band decided on `Number(spread.toFixed(2)) <= HEIGHT_GREEN_SPREAD_CM`: fails on the height boundary test (1 failed, 53 passed). Both killed, as claimed. The two new assertions are real: 3.501 cm gives `AMBER` with exactly `["HEIGHT_SPREAD"]`; 5.0 cm is accepted, 4.99 cm is `SITREACH_SITTING_STILL` with `minCm` 5. Hand check: reach list is -20 for 40 frames then `-20+5` for 40, so excursion is 5.0 and `5 < 5` is false, accepted; at 4.99 it is rejected. Correct. |
| C4 evidence | Judged below. |

## Findings

### M-R3-1 (MAJOR) `persist()` now hides a failed save from `commitResult`, so a recording can be released with its result only in memory
`index.html:628-633` (`persist`), `index.html:5189` (caller), `src/storage/attemptStore.js:101-104` (`commitResult`).
`commitResult` runs the callback `() => { state.results[key] = ...; persist(); }` and, only if it returns, deletes the recording journal ("only after it returns is the journal removed"). Before this round a full storage made `persist()` throw, the journal stayed, and recovery at the next start kept the video as an uncounted recording. Now `persist()` swallows the failure, so the journal is deleted although the result exists only in `state` in memory. If the app is killed or the page reloaded while storage is still full, the result is gone, the journal that would have recovered the video is gone, and the screen said "saved". The catch at `:5190` ("the result is counted and saved") is then false. Integrity must fail closed (CLAUDE.md).
Fix: make `persist()` return `r.ok`. In the `commitResult` callback write `if (!persist()) throw new Error("state not saved");` so the journal is kept and the existing `JOURNAL_CLOSE_FAILED` path logs it; correct the comment at `:5190`; and tell the assessor that the attempt is not saved (a bilingual message, not only the storage-full banner). Regression test first: through the page's own code, a storage that always throws, `commitResult` must reject and the journal must remain.

### M-R3-2 (MAJOR) The storage-full toast is never cleared, stays after the storage recovers, and the 30 s throttle does not do what the docs say
`index.html:632` and `:5603`, `toast()` at `:5632`.
`VW.toast` is nulled only by the timer inside `toast()`. `persist()` sets it with no timer, so once set it is redrawn on every non-capture render (and replays the `pop` animation each time), with no dismiss. It is not cleared when saves work again (`note(true)` resets the watch but not `VW.toast`), so after the assessor frees space the screen still says "nothing more is saved until then". Which message survives also depends on whether an earlier `toast()` timer happens to be pending. TUNABLES and the developer file describe "at most every 30 s"; in effect it is "forever until some other toast". The test hides this: `tests/state_save.test.js` ("after a failure that is over...") sets `ctx.VW.toast = null` by hand.
Fix: use a flag, not the one-shot toast. `persist()` sets `VW.saveFailed = !r.ok` on every call; `render()` draws a banner (bilingual, `role="status"`) while the flag is true and nothing when it is false. Then the throttle and `toldAt` are not needed for display (keep `createSaveWatch` for the log only, or delete the tell part and its TUNABLES row). The banner must also show on leaving the capture screen. Tests: flag true while failing, false after the first successful save without any manual reset, banner text in both languages, banner not built on the capture route and present on the next route.

### M-R3-3 (MAJOR) `removeAthlete` tells the user "removed" when the final save failed
`index.html:5621-5622`.
After the athlete is filtered out of `state`, `persist()` is called and the result ignored, then `toast(a.name + " removed")`. If that save fails, `persist()` sets the storage-full message, which `toast()` immediately overwrites with "removed" (`toast()` sets `VW.toast = msg; render()`, and the second `persist()` within 30 s does not tell again). The phone then holds the athlete's full data in `sai_ios_state_v5` while the screen says removed. That breaks the confirm text and CN-7.1.2 (withdrawal fails closed). It is unlikely (the state is smaller after the removal and the copy has just been dropped), but it is exactly the case the withdrawal rule exists for. Same root cause as M-R3-1.
Fix: with `persist()` returning `ok`, `if (!persist()) return toast(t("Could not save the removal, the athlete is still stored on this phone", "हटाना सहेजा नहीं जा सका, एथलीट अब भी इस फ़ोन पर है"));` and log it. Test: storage that fails only the post-removal save; the athlete must not be reported as removed.

### m-R3-1 (MINOR) The toast "nothing was removed" is untrue when the copy was dropped and the recordings then fail
`index.html:5614-5615`. If `dropLegacyBackup` succeeded and `VDB.removeFor` throws, the function returns with "...so nothing was removed". State is consistent (athlete, results, videos intact; only the temporary copy is gone) and the user is told to retry, which is safe, but the sentence is not exact. No test covers this order.
Fix: add a test for "drop works, `VDB.removeFor` throws": athlete and results stay, one toast, copy gone, `MIGRATE_BACKUP_DROPPED` logged. Either reword the sentence ("the athlete was not removed") or leave it and note it in KI-009.

### m-R3-2 (MINOR) Tests that cannot fail or that hide behaviour
- `tests/state_save.test.js` "C1: the toast has Hindi too": `const mods = await moduleGlobals(); ... expect(mods).toBeTruthy();` asserts nothing about the claim; remove both lines.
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
