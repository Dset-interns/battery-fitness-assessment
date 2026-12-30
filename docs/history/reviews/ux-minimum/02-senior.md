# UX minimum: senior review, round 1 (commit 583c011 on dev-hemanth, base 4c3db3f)

Scope: `git diff 4c3db3f..583c011`, the touched functions, and the cited rules. `npm run verify` and Playwright were run by the orchestrator (green) and not re-run. No mutants run. No video or photo was opened; the splitter check below is a node script on the protocol texts, numbers only.

## Verified without findings
- Edit scope: `applyAthleteEdit` copies only `EDITABLE_FIELDS` (name, age, gender, school, idType, externalId, date); id, consent, results, parents' heights are carried over (unit test pins this). `date` has no input in the form, so it never changes in practice.
- Audit entry: one `{at, by, field, from, to}` per changed field, appended to a new array (old array never mutated), no entry and no persist when nothing changed.
- Rollback (`index.html` `editAthleteSave`): `Object.assign(a, next)`, on failure delete keys not in `before` (removes a first-time `edits`) then `Object.assign(a, before)`. Complete. The e2e would fail if either half of the rollback were missing (second save must give age 25 and `edits.length` 1). The log entry `ATHLETE_EDIT_NOT_SAVED` carries a fixed message only: no name, age or ID.
- Aadhaar: full number never stored; box is empty on edit; fewer than 4 digits keeps the stored masked value; 4 or more digits are masked to the last 4 as at registration.
- `regOK` still applies on edit (age 5 to 25, name, gender): the cap cannot be bypassed.
- XSS: every inserted string goes through `esc()` (name, school, audit field/from/to/by, bullets); the numbers panel uses `textContent`; cue text comes from constants.
- Splitter: all 20 texts (10 tests x en/hi) run through `guideSentences`: joined output equals the original text with whitespace normalised in all 20 (no word dropped or duplicated). Sentence counts 2 to 9. Three short bullets ("No bouncing.", the Hindi one, "Backward overhead throw.") are fine as bullets.
- Bilingual strings present for every new visible string except the numbers panel text (see MINOR 3). No debug output, no network, no empty catch.
- Footage rule: nothing opens or reads footage; tests are synthetic.

## Findings

### MAJOR 1: an age edit can turn a self-consented adult into an unconsented minor
`ios/iphone-pwa/index.html:3838` (`editAthleteSave`), `:3625` (`pickNeedsConsent`), `:5829`, `:6004`. The consent record stores `minor` and `rel: "self"` at signing time. `pickNeedsConsent`, `eligibleAthletes` and `consentBlocks` look only at `a.consent` being present. So an athlete registered at 18 or more with a self-signed consent can be edited to age 16 and is immediately eligible and recordable with no parent or guardian consent. The reverse (17 to 18) leaves a guardian consent on an adult. The developer note says the consent is "not changed", which is correct, but the consequence for consent is not handled. Consent fails closed (CLAUDE.md).
Fix: in `editAthleteSave`, when `(next.age < 18) !== !!a.consent.minor`, do not leave the athlete eligible on the old consent. Either (a) refuse the save for that case with a bilingual message telling the assessor to record a new consent (use the existing `consentresign` flow: save the edit, then open the consent screen with `VW.consent.resign = true` and make the athlete not eligible until the new consent is saved), or (b) block the edit across 18 and tell the assessor to remove and register again. Add a unit test for the 18 boundary (both directions) and an e2e for the adult to 17 case.

### MAJOR 2: the live cue "Lie flat" is shown while the athlete is rising or lowering
`ios/iphone-pwa/src/core/liveCues.js:279-285`, `tests/core/liveCues.test.js:11-13`. For the in-between posture (neither `isSupineFlat` nor `isCurledUp`) the function returns `LIE_FLAT`. That posture is most of every rep, in both directions. A mid-rise athlete is told "Lie flat" / "सीधे लेटें", which is the opposite of the movement. The function's own doc comment says the in-between case shows nothing (`null`), and the code and the test disagree with it. Knee cue (`kneeOver` = knee > `KNEE_AMBER_DEG`, 90, "Keep knees bent") is correct and correctly first.
Fix: return `null` for the in-between posture (remove `LIE_FLAT` and its Hindi string, or keep it only if the page can tell the descent end, which it cannot from one frame); change the test to expect `null`; the page already skips drawing when the code is null (`if (cueCode)`).

### MINOR 1: stale `VW.editId` gives a false "Changes saved" and a lost registration
`index.html:5972-5980` (`saveath`), `:6077` (`startflow`). Back from the edit form does not clear `VW.editId` or `VW.reg` (only `go` and `addath` do). Path: Edit athlete A, Back, remove A, Home, Start (no athletes, `startflow` does `nav("register")`): the form opens prefilled with A's data (`VW.reg` stale), and Save takes the edit branch, `a` is undefined, `if (a && ...)` is skipped, the form is reset, "Changes saved." is shown and nothing is registered.
Fix: clear `VW.editId` and reset `VW.reg` in one helper called from `goBack` when leaving `register`, from `startflow`, `addath` and `go`; and in `saveath` when `VW.editId != null` but the athlete is not found, drop the edit state and fall through to `registerAthlete(R)` instead of toasting success. Add an e2e or source-pattern test for it.

### MINOR 2: untested paths
`e2e/tests/athlete-edit.spec.mjs`, `tests/core/athleteEdit.test.js`. No test for: Aadhaar kept when the box is empty (`index.html:3840`), Aadhaar replaced by 4+ digits, gender change, an ID-type change to "none" (externalId cleared), the 18 boundary (MAJOR 1), the stale-state path (MINOR 1). Fix: add unit coverage by extracting the Aadhaar/external-id computation into a pure function in `athleteEdit.js` (it is currently inline in the page, which also breaks "measurement/logic pure" practice), plus the e2e cases above.

### MINOR 3: numbers panel is English only
`src/core/liveCues.js:293-294`, `index.html` `#liveNumbers`. "Knee ... (bend to 90 degrees or less) · Torso" has no Hindi. Fix: add a `lang` parameter (or pass labels) with Hindi text, and test both.

### MINOR 4: requirements matrix not updated
`docs/REQUIREMENTS_MATRIX.md` is not in the diff. CLAUDE.md requires it in the same commit. FSR-4.2.5 (corrections keep the audit trail) in particular changes status: on the phone the edit trail is kept, but it is not synced and the server upserts athletes by `local_id`, so a synced name or age is overwritten with no history. Fix: update the FSR-4.2.5 row and add rows for edit, live cues and bullets with the true status ("Partly").

### MINOR 5: edits made after a sync are not marked for re-sync, and the trail is not exported
`index.html:3208` (`buildSyncBatch` sends current values, no `edits`). Owner question already raised in 01-developer.md. Fix expected: record the owner decision in the matrix; until then state it in the field-test brief.

### NIT
- `index.html:3600` audit list: `from`/`to` shows the raw field name (`externalId`) untranslated, and the time is UTC with no label. Show a translated field label and "UTC" or local time.
- `index.html` Edit button: `.ib` with 0.78rem text; check the tap target is at least 44 px on the Narzo.
- `index.html:3841`: `state.assessor` is passed untrimmed as `by`; trim it (the consent record trims). An empty assessor gives an empty `by` silently; consider blocking the edit.
- `sw.js`: cache jumps v20 to v23 (fine if 21 and 22 were used by other branches; say so in the commit message).
- Guide bullets hide sentences 4 onward behind "More detail"; owner should confirm that no foul rule (for example sit-ups knee/hands rules) sits only behind it. The text itself is unchanged.

## Verdict
CHANGES REQUIRED

---

# Round 2 (final), fix commit 904b4d6

Read: the Round 2 section of 01-developer.md and `git diff 583c011..904b4d6` (athleteEdit.js, liveCues.js, the editAthleteSave, saveath and situps-numbers hunks of index.html, the unit and e2e tests, the matrix rows). Verify, hygiene and matrix check (1450 tests) and the Playwright runs were done by the orchestrator and not repeated. No mutant run. No video or photo opened.

## Round 1 findings, status

- MAJOR 1 (age across 18): CLOSED. `ageChangeNeedsNewConsent(a, newAge)` compares `!!consent.minor` with `newAge < 18`. `consent.minor` is always written by the consent save (`minor` at index.html:6015, `age < 18`), so the comparison is on the right basis. The check runs in `editAthleteSave` before `applyAthleteEdit`, `Object.assign` and `persist()`, so on refusal nothing is changed, no `edits` entry exists (no first-edit residue) and the function returns false. `saveath` then returns without resetting `VW.reg` or `VW.editId`, so the form keeps what was typed. The message is bilingual and tells the assessor what to do. Boundaries tested at 17, 18, 5 and for no consent; the e2e covers 22 to 16 refused (message, form value kept, age 22, `edits` undefined) and 22 to 19 saved. Fails closed. The owner question (refuse, or clear the consent and re-sign) stays an owner decision and is raised in 01-developer.md.
- MAJOR 2 (no cue mid-rep): CLOSED. `situpLiveCue` returns null for the in-between posture; `LIE_FLAT` and its Hindi string are removed from the typedef, `SITUP_CUES` and the test (now `toBeNull()`). A grep for `LIE_FLAT`, "Lie flat" and the Hindi text finds only index.html:5101, which is the separate READY/GO banner "Lie flat, hands behind the neck" (a start instruction, not the live cue), so no dead cue code or text remains. The page skips drawing when the code is null.
- MINOR 1 (stale `editId`): CLOSED for the false success. `saveath` now clears `VW.editId` when the athlete no longer exists and falls through to `registerAthlete(R)`, so the stale path registers a new athlete (or tells the assessor if the save fails) instead of toasting "Changes saved". The form's title also follows the existing-athlete test (`editing` at :3600), so it shows a new registration.
- MINOR 2 (untested): CLOSED for the Aadhaar and ID-type logic (see equivalence below), the 18 boundary and the age e2e. Gender change is covered by the existing `applyAthleteEdit` field tests. The stale-editId path has no test (see NIT 1).
- MINOR 3 (numbers panel in Hindi): CLOSED, `situpNumbersText(ev, deg, lang)` with the Hindi branch tested, and the page passes `state.lang`.
- MINOR 4 (matrix): CLOSED for FSR-4.2.5, status stays "Partly" and the evidence now says edits are kept on the phone and not yet sent or exported; matrix JSON and generated markdown agree. (Rows for the cues and bullets were asked for in round 1 and not added; this is a NIT, not blocking.)
- MINOR 5 (sync and export of edits): stays an owner decision, stated in the matrix evidence; not a code defect in this job.

## `externalIdFromForm` against the old inline code

Old: `none` gives ""; `Aadhaar` gives "XXXX XXXX " plus the last 4 digits, and when fewer than 4 digits were typed and the athlete's stored `idType` is Aadhaar the stored `externalId` is kept; any other type gives `idNo.trim()`. New: the same three branches in the same order with the same conditions. Differences: (a) the keep case returns `previous.externalId || ""` where the old code could produce `undefined`, a safe change; (b) a non-string `idNo` no longer throws, `String(... || "")`. Worked examples: Aadhaar "1234 5678 4321" gives "XXXX XXXX 4321" (both); Aadhaar "" for an Aadhaar athlete keeps "XXXX XXXX 9999" (both); Aadhaar "" for an APAAR athlete gives "XXXX XXXX " (both, the tests pin it); APAAR "  A1B2  " gives "A1B2" (both). Equivalent for every input the old code handled.

## No new silent path

The refusal toasts and returns false; the storage failure keeps its existing toast and `logEvent("error", ...)`; the stale-edit branch is not silent (it registers and the normal registration messages apply). No empty catch, no network call, no debug log.

## New findings

- NIT 1, `tests` (no file): the stale-editId path (Edit, Back, remove, register through the form) has no test. Add one e2e or a source-pattern test when the next UX job touches the flow. Not blocking.
- NIT 2, `ios/iphone-pwa/index.html:5962-5981`: in the stale case the register form is still prefilled with the removed athlete's details (`VW.reg` is not reset by Back, only the `editId` is dropped on save). The assessor sees the data on screen and saves what they see, so no wrong data is stored, but resetting `VW.reg` in the same helper that clears `editId` would be cleaner. Pre-existing pattern, not blocking.
- NIT 3, `src/core/athleteEdit.js:externalIdFromForm`: an Aadhaar entry with fewer than 4 digits for a new Aadhaar athlete stores "XXXX XXXX " with no digits. This is the old behaviour, now pinned by a test; consider requiring 4 digits in `regOK` later.
- NIT 4 (carried): rows for edit, live cues and bullets in the matrix; the round 1 NITs (field label and UTC in the audit list, tap target of the Edit button, trim of `state.assessor`, cache version note, foul rules behind "More detail") are unchanged and still open for the owner.

No BLOCKER and no MAJOR remains.

APPROVED
