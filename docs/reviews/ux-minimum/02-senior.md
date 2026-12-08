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
