# Field builds (debug APKs for the field validation, 12 to 15 Dec 2026)

The field build is a **debug** APK (it contains the debug-only sit-up trace module, off by default). It is built from a tagged commit in a clean
checkout (`git worktree add ../bfa-field-apk <tag>`, then `cd app && ./gradlew :webapp:assembleDebug`). APKs are never committed; they are kept
on the team's laptop outside the repository.

| Tag | Commit | File | SHA-256 | Built |
|---|---|---|---|---|
| `measurement-freeze-2026-12-09` | ab31c44 | `DSeT_BatteryTest_v0.2.0-debug.apk` (37,271,417 bytes) | `f4b6b03fc2623f9bcac8d91bb46ec7670f108edec895162b497e215012310274` | Wed 9 Dec 2026 |

Check on each phone's laptop copy before installing: `shasum -a 256 <file>`.

## Rules for the field build
- Thursday 10 Dec is the blocker lane only: crashes, data loss or a clearly wrong measurement, each with the owner's OK, as a small change with a test. Then rebuild, re-tag `measurement-freeze-2026-12-10` and add the new row above. Nothing else changes in the field build.
- Installing a different build over an installed one can fail (a debug build is signed with the machine's own debug key) and uninstalling deletes the phone's data: **export both CSV files from the phone before any reinstall or build switch** (pilot rule).
- `hygiene.mjs --apk` on a debug APK reports the sit-up trace module and its marker on purpose; the hygiene check is for the release APK only.
