# Priority tiers of the requirements matrix

Every row of `requirements.json` has a `tier`. The daily report gives the counts per tier and lists the open blockers by name (`npm run matrix:report`).

| Tier | Meaning | Rows |
|---|---|---|
| **blocker** | Exactly: the FSR section 13 checklist items (the 22 mandatory artifacts, the iOS build, the checklist itself); the mandatory rulings **C01, C02, C03, C04, C06, C11, C26, C29, C35, C39, C41, C47, C52, C53, C57**; and the Concept Note's disqualifying rules (section 7.1 data protection, section 7.3: Android and iOS, offline, the target device, languages, no Play Services). Decided by the owner on 2 Dec. | the FSR rows whose source says 13; the 15 ruling rows; the Concept Note 7.1 and 7.3 rows |
| **scored** | Everything else: every other requirement is a feature or a document that is judged. | all other rows |
| **nice** | Kept in the schema for later; no row is in it today (the owner's rule is "everything else is a scored feature"). | none |
| **info** | N/A rows: information with nothing to build (the check enforces that N/A and info go together). | the N/A rows |

The owner's own checklist of 30 Nov (rows U-PKG, U-PLT and so on) repeats many of these items. A row there is tiered by its own source, so the same artifact can show as a blocker under its FSR row and as scored under the U- row; read the blocker list as the FSR rows.

Defects that a review finds in code outside a row's own scope are recorded in `docs/Known_Issues.md` first and are tied to the row they violate in that row's evidence, not given a row of their own (for example KI-010, the media route that does not check the device binding, is cited by U-ANS.29). A row is added only when a source document names the requirement.

A row moves by editing its `tier` in `requirements.json` and running `npm run matrix`.

## Code citations in a row

A `code` entry may be `path` or `path:line`. `npm run matrix:check` only proves that the path exists and that the line is not past the end of the file; it does not prove that the line still holds the code the row is about. After adding or moving code in a cited file (above all `ios/iphone-pwa/index.html`, where one job can shift every later line), re-check each row that cites it and re-point the lines in the same commit as the code. Where the code is likely to move, name the function in the evidence text.
