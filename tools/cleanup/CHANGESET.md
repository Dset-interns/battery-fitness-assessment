# Cleanup change set (task G3): APPLIED on 1 Dec 2026

Approved by the project owner on 1 Dec. The archive tag `archive/pre-final-cleanup` points at the last commit that still has the legacy code (8d52d35).

## 1. Archive the current state (you run these)

```bash
git add -A && git commit -m "Checkpoint before final cleanup"       # your message; all pending work goes in first
git tag archive/pre-final-cleanup                                   # history keeps the old app, the Swift package and the lab
git push origin archive/pre-final-cleanup                           # optional, so the tag survives on the remote
```

## 2. Remove (dry run, counted today from `git ls-files`)

| Folder | Tracked files | Lines | Why |
|---|---|---|---|
| `app/app/` | 38 | 4,900 | Legacy Compose app. Does not compile (`Navigation.kt:137`). Old age rules. |
| `ios/BatteryFitnessIOS/` | 10 | 2,107 | Old Swift package. Tests cannot run without Xcode. Old age rules. |
| `lab/` | 9 | 1,576 | Old Python prototypes. Its test asserts the pre-revision rules (30 s under 12). |

```bash
git rm -r app/app ios/BatteryFitnessIOS lab
```

## 3. References that would dangle (fix in the same change)

| File | Lines | Change |
|---|---|---|
| `app/settings.gradle.kts` | 25-28 | Remove the `legacyApp` include and its comment |
| `.gitignore` | 24-25 | Drop `lab/clips/`, `lab/out/`; keep a rule that no footage is ever tracked |
| `README.md` | 116, 182 | Remove the `lab/` row; keep the "footage is never committed or uploaded" statement with the right path |
| `app/BUILD.md` | 5, 102 | Remove the legacy-app and Swift-package notes |
| `ios/README.md` | 3-13 and the "Working with no internet" text | Rewrite: it describes the old Swift package; keep the Home Screen web app and sync parts |
| `ios/webapp/BUILD.md` | 65 | Remove the old Swift package note |
| `docs/TECHNICAL.md` | 11, 24, 27, 28 | Remove the three rows and tree lines |
| `docs/HANDBOOK_COMPLIANCE.md`, `docs/REQUIREMENTS_CHECKLIST.md` | various | Remove statements about the old code carrying pre-revision rules |
| `ios/iphone-pwa/index.html` | none | No code depends on the removed folders |

## 4. Verify

```bash
cd app && ./gradlew :webapp:assembleDebug        # still builds
cd .. && npm test                                # still green
git clone . /tmp/clean-check && cd /tmp/clean-check && grep -rn "app/app\|BatteryFitnessIOS\|lab/" --include="*.md" --include="*.kts" . | head
```
