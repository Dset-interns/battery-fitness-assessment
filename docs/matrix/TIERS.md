# Priority tiers of the requirements matrix

Every row of `requirements.json` has a `tier`. The daily report gives the counts per tier, and the open rows of the first tier by name (`npm run matrix:report`).

| Tier | Meaning | How a row gets it |
|---|---|---|
| **blocker** | Without it the submission is incomplete or disqualified. | The 22 mandatory artifacts (FSR 12) and the package (U-PKG); the signed release APK, its name, the About screen, the iPhone build, offline operation and the airplane-mode test (U-PLT 1-3, 6-11, 25, 27); the demo, compliance and declarations (FSR 7, 9, 13); data protection (Concept Note 7, U-DP, the footage rule); anything whose text says disqualification. |
| **scored** | A feature or a document the evaluators judge: the measurements and their accuracy (KHOJ, Concept Note 5-6, rulings), the report card, sync, the backend, validation results, the HLD/LLD contents, and the engineering standards that show in the code and tests. | Everything not in the other tiers. |
| **nice** | Optional or polish. | The text says "optional", or an internal working rule (S-ARCH, S-CONST, S-WORK). |
| **info** | N/A rows: information with nothing to build. | Status N/A (the check enforces that N/A and info go together). |

This first classification is rule-based, not a reading of the organisers' scoring sheet (which is not on this machine). **The owner should review the blocker list**; a row moves by editing its `tier` in `requirements.json` and running `npm run matrix`.
