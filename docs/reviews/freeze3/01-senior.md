# Senior review, freeze3: commit 493d996 (owner decisions 9 Dec) and 1942d31 (pilot CSV)

Round 1. Scope: the diff only. `npm run verify` green per orchestrator (not re-run). No footage opened.

## Verdict: CHANGES REQUESTED (one MAJOR, test gap only; the code itself is right)

## Findings

### MAJOR
- M1 tests/jumps/vertical_jump_heels.test.js (no test) vs ios/iphone-pwa/index.html:2843-2850. The two new branches of the vertical-jump change are unproven.
  (a) "A candidate with raised heels is skipped when another candidate has heels down" has no test: every heel test uses one jump. Mutant: `best` taken from `candidates` instead of `eligible`: all 17 tests in vertical_jump_heels pass.
  (b) The `verticalHeelsDownChecked` gate has no test with the flag off. Mutant: `const heelsChecked = true;`: the whole suite (1503 tests) passes. The "checked under the profile flag only" requirement can therefore regress silently.
  Fix: add (1) a two-candidate case (one raised heels with the higher jump, one heels down with the lower jump): expect valid, value = the lower jump, no VJ_HEELS_RAISED; (2) all candidates raised: expect the rejection with the cm of the worst candidate; (3) a profile with verticalHeelsDownChecked false (stub jumpRules in the legacy loader) and heels 10 cm raised: expect no rejection, no heel reason.

### MINOR
- m1 ios/iphone-pwa/src/export/pilotCsv.js:143 (`toe_over_line_cm`) is read only from AUDIT_BJUMP_LINE, which exists only on a valid jump. A foul (rejection BJ_TOE_OVER_LINE, params.cm) therefore has an empty `toe_over_line_cm`, and the far-toe cm of BJ_FAR_TOE_OVER_LINE is not exported at all, yet the stated purpose is false-foul and amber rates. Fix: when no audit entry exists, fall back to the `cm` param of the BJ_TOE_OVER_LINE reason (same way `heelRaiseCm` reads reasons); add a column or document that the far toe is only in reason_labels. Add a test for a foul row.
- m2 tests/project/pilot_csv.test.js:209: the heel-raise test uses an amber valid attempt only, which is no longer what the app writes (a rejection with `valid:false`, `reasons:[VJ_HEELS_RAISED]`). Fix: add a rejected attempt case (`attempt_status` technical, `vj_heel_raise_cm` = cm).
- m3 docs/PILOT.md ~96: "The columns of the results file are, in order" lists the old order (attempt_status etc. are not in it) and omits the nine new columns, so the doc contradicts RESULT_COLUMNS. Fix: replace the list with the real order from RESULT_COLUMNS (new nine last).
- m4 ios/iphone-pwa/index.html (bindAbout, `() => { /* a release build ... */ }`): an empty rejection handler with only a comment; CLAUDE.md says no empty catch blocks. It is the normal release path, but make it explicit: `() => { card hidden stays }` is not code either, so either log once at "info" level via logOnce, or note the exception in the standards test list.
- m5 Old stored results: attempts saved before this commit with an AMBER `VJ_HEELS_RAISED` (valid, value) still use a slot and render (renderReason works on the code), but reasons.js now lists the code as kind "reject". Harmless for the pilot; note it in Known_Issues so nobody reads the old rows as rejections.

### NIT
- n1 tools/release/hygiene.mjs:157 comment and message still say "the one guarded import"; index.html now has two `import("./debug/situpTrace.js")` (startSitTrace, bindAbout). The /g regex lets both pass; reword to "the guarded imports".
- n2 tests/core/sitTraceGate.test.js "the page wires the gate": regex over index.html source. Acceptable for an inline page, but it cannot catch a card shown in release. The behaviour (hidden by default via `hidden`, shown only after a successful import) is right in the code.

## Checks done and found correct
- Broad jump (broadJump.js:76-103, index.html toeNearX): foul only from nearOver (camera-side toe, `s.ft`); far toe over the line only amber BJ_FAR_TOE_OVER_LINE; near toe missing or non-finite gives BJ_TOE_NOT_SEEN and never a foul (also when the argument is absent); both reasons together are ordered (far, not seen, heel). Hand check: line x 400, CM cm/px, near toe at +10 cm gives foul cm 10.0 (> 3 reject), at +2 gives BJ_TOE_NEAR_LINE only (far reason is suppressed), mirrored dir -1 correct. toeNearX is shifted in alignPose (phone-shift correction), like the other X keys. nearToeAtTakeOff: median, even count averages, share threshold reuses BJ_MIN_FOOT_SEEN_SHARE, empty input safe, no division by zero. Set-up text is EN and HI.
- Vertical jump: reject path uses `rejected()` (reasons[0] = VJ_HEELS_RAISED, rejectKind "nothing"), TABLE says technical so attemptUsesSlot is false and retake refuses it (RETAKE_TECHNICAL); heels not seen stays amber; `worst` is computed only when every candidate is raised, so raiseCm is always a number. Cue EN and HI present. Pilot CSV `heelRaiseCm` reads `reasons`, which a rejection also fills, so it works for a rejected attempt (untested, see m2). migrate.js does not mention the code.
- Sit-up trace: the gate is pure and tested (release build, debug build with the setting off, setting on, storage failing). The module is loaded only when enabled. Key `bfa_debug_situp_trace` is a plain localStorage value; no code exports or syncs localStorage settings (grep). File name `situp_trace_attempt<N>_<base36 time>.csv`, no name or id. hygiene.mjs still bans the folder in release assets, the SITUP_TRACE_V1 string and `situp_trace_*.csv` in the repo; the About card is `hidden` until the debug module imports.
- Pilot CSV 1942d31: the nine columns are appended at the end (older files keep order, tested); cells go through csvCell (quoting and formula defusing); a null or non-finite number gives an empty cell, never 0; sr_setup_confirmed is yes or no only for Sit and Reach.
- Standards: no network calls, no debug logs, no secrets; strings bilingual; reasons stored as codes and params.

## Mutants (2 required, 3 tried; all restored with git checkout, tree clean apart from the untracked daily report)
1. BJ foul judged on `over` (far toe) instead of `nearOver`: KILLED (5 tests fail in broadJump.test.js and broad_jump_page.test.js).
2. VJ `best` from `candidates` instead of `eligible`: SURVIVED (see M1a).
3. VJ `heelsChecked = true` (profile flag ignored): SURVIVED (see M1b).

(Round 1 verdict: CHANGES REQUESTED.)

## Round 2 (reviewed the diff of e491c1f only; verify not re-run)

- M1 FIXED. tests/jumps/vertical_jump_heels.test.js adds: two jumps, the raised-heel one skipped and the heels-down one scored (value equals the single-jump base); two jumps both raised, rejected with the larger raise (cm 12, maxCm 4); profile-off (`verticalHeelsDownChecked:false` via `jumpRules` override) neither rejected nor amber. Both round-1 mutants (best from `candidates`; `heelsChecked = true`) are the cases these assert on; orchestrator reports they now fail (2 tests). Accepted.
- m1 FIXED. `toeOverLineCm()` falls back to the BJ_TOE_OVER_LINE reason cm; `far_toe_over_line_cm` appended as the last column (earlier columns keep place; test also pins `session_date` at length-11); tests cover foul, far-toe and none.
- m2 FIXED. Rejected VJ_HEELS_RAISED row test: attempt_status technical, vj_heel_raise_cm 10, valid "no".
- m4 FIXED. The rejection handler now calls `logOnce("info","SITUP_TRACE_SWITCH_HIDDEN", ...)`.
- m5 FIXED. Note added to Known_Issues (KI-016).
- n1 FIXED. hygiene.mjs wording now "guarded import(s)".
- m3 PARTLY OPEN (MINOR, docs only, does not block). docs/PILOT.md has a new paragraph describing the added columns, but the sentence "The columns of the results file are, in order: ..." still lists the old order (no attempt_status, attempt_at, retake_reason, replaces_attempt, and none of the ten added columns), so it still disagrees with RESULT_COLUMNS. Fix expected in the next docs commit: replace that list with the exact RESULT_COLUMNS order (or delete the list and point to src/export/pilotCsv.js).
- n2 unchanged (accepted).

No BLOCKER or MAJOR open.

APPROVED
