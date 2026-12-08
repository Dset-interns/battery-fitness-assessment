# UX minimum before field validation (12 Dec): developer report (main session, 8 Dec)

Owner decision of 8 Dec: UI only, before 12 Dec: signature Clear/Redo; editable athlete details with an audit trail; plain live cues instead of angle text; bullet-point instructions with "More detail". The rest of ux-simplify comes after the freeze. Review: senior only (no measurement, consent record or storage format is changed; the edit adds an `edits` array to an athlete).

## What changed
1. **Athlete details editable, with an audit trail.** `src/core/athleteEdit.js` (pure): `applyAthleteEdit(athlete, values, at, by)` changes only name, age, gender, school, ID type, ID number, assessment date, and appends one `{at, by, field, from, to}` per changed field to `athlete.edits` (never rewritten; no change gives no entry). Page: an "Edit" button on each athlete row of the setup screen opens the registration form in edit mode (title "Edit athlete", parents' heights hidden, a note that results and consent are not changed, the last five changes listed). `editAthleteSave` saves with `persist()` and puts the athlete back as it was, with a message, when the save fails (same pattern as `registerAthlete`). The log entry on failure holds no name or detail. Results, the consent and the athlete id are never touched. An Aadhaar number is stored masked: an empty box keeps the stored one.
2. **Plain live cues on the sit-up screen.** `src/core/liveCues.js` (pure): `situpLiveCue(ev)` gives "Keep knees bent" (knees too straight, first), "Curl up" (flat), "Go down" (curled up), "Lie flat" (in between), in English and Hindi; the canvas draws that word at the knee instead of "Knee 95° ⚠ >90°" and "Torso 40°". The numbers are in a collapsible "Numbers" panel (`#liveNumbers`), updated every frame.
3. **Test instructions as bullets.** `src/core/guideBullets.js` (pure): the protocol text of a test (`guideEn`/`guideHi`) is split into sentences, the first three are bullets, the rest are behind a "More detail" `<details>`. The words are not changed. Done on the test protocol card only (not yet on the consent and registration screens).
4. **Signature Clear/Redo.** The consent pad already had a Clear button; it now reads "Clear and sign again" (Hindi too) with an aria-label. It is the only signature pad in the page.
5. `sw.js` cache v23 and the three new modules in `MODULES`.

## Tests
- Unit: `tests/core/athleteEdit.test.js` (7), `liveCues.test.js` (5), `guideBullets.test.js` (5). The source-pattern test in `tests/consent_save.test.js` that `saveath` resets the form only after `registerAthlete` returned was made to look from the `registerAthlete(R)` call on (the edit branch of `saveath` comes before it).
- e2e (private port): `athlete-edit.spec.mjs` (edit saved with assessor, time and old to new and the consent kept; no change gives no entry and Back leaves the athlete; storage full rolls back with a message and saves when the storage works again), `ux-minimum.spec.mjs` (three bullets, More detail hidden until opened, en and hi). Also run and green: consent-save-failed (6), main-path (6), coach-order (2), pose-situps (3).
- `npm run verify`: exit 0, 83 files, 1445 tests, hygiene and matrix checks passed.

## Not done / owner decisions
- "Redo" for a recorded consent (replace a saved signature) is not built: the pad is cleared before saving, which is what the pilot needed. A consent already saved can be replaced only by removing and registering again. Owner: is that enough?
- The audit trail keeps the old name, age and school in the athlete record, on the phone (the state is already local and holds the same data). It is not in the sync batch or the pilot CSV yet. Owner: should it be in the CSV?
- Age edits: results already recorded keep their stored rating (computed at record time); the age shown on the report follows the athlete record. The age cap 5 to 25 (`regOK`) is unchanged.
- Hindi strings added here are not native-read (KI-005): "Edit athlete / एथलीट बदलें", "Changes saved", the change-not-saved message, the four cues, "Numbers / संख्याएँ", "More detail / और विवरण", "Clear and sign again".
- Not in this job: bullets on the consent and registration screens, the Back button that never loses data, the screen-flow document, the barefoot instruction, the sit-ups "Bend the knees more" message check (rest of ux-simplify).
