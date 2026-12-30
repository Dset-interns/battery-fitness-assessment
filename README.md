# Battery Fitness Assessment

An app for the 10 SAI Battery Fitness Assessment tests. A teacher records each test with a phone, and the phone itself
measures the result. It works without internet, in English and Hindi, and needs no Google Play Services.

Built for the National Hackathon on AI-Powered Battery Fitness Assessment (NeGD, MeitY, in partnership with MYAS).

## Where things are

| Folder | What it holds |
|---|---|
| [`web/`](web/MAP.md) | The app: screens, measuring, scoring, saving. `web/MAP.md` names every file. |
| [`app/`](app/BUILD.md) | The Android app around `web/`. |
| [`ios/`](ios/README.md) | The iPhone app around `web/`. Written, not built yet: it needs a Mac with Xcode. |
| [`backend/`](backend/README.md) | The server that receives results. |
| `planned/` | Finished parts the app does not use yet: one saved record per athlete, file encryption. |
| [`tests/`](tests/README.md) | Unit tests. `tests/README.md` says what is where and how to run them. |
| `e2e/` | Browser tests of the whole app. |
| [`tools/`](tools/README.md) | Helper programs: file map, requirements check, release check, phone tools. |
| [`docs/`](docs/README.md) | Submission papers, requirements, field work, history. |

## Start

```bash
npm install
npm run dev              # the app in a browser on this computer
npm run verify           # every check except the browser tests
npm run e2e              # the browser tests
cd app && ./gradlew :webapp:assembleDebug     # the Android app (gradlew.bat on Windows)
```

Versions and set-up are in [`docs/TECHNICAL.md`](docs/TECHNICAL.md), the pinned server packages in [`BUILD.md`](BUILD.md).

## How it measures

- **Real references.** The handbook puts something of known size in most tests: a marked wall, a tape, lines 10 m apart.
  The app uses such a reference, an A4 sheet or the athlete's measured height, instead of guessing depth from a flat picture.
- **Written rules, not learned ones.** The handbook lists the fouls in words, so the app checks them directly. There is no
  trained "cheat detector".
- **Every doubt is shown.** A result is green, amber or red, and every result that is not green says why.

## Data protection

- Videos are analysed on the phone. No athlete video goes to a commercial cloud service.
- Footage is never committed: `.gitignore` leaves out videos and pictures of people.
- Details: [`docs/DATA_PROTECTION.md`](docs/DATA_PROTECTION.md).

## What we do not claim

- **No accuracy figure is a measurement yet.** The plan to measure it is in [`docs/VALIDATION.md`](docs/VALIDATION.md).
- **Hair adds to a height read by camera.** A person presses the measuring bar through the hair; a camera sees its outside.
- **Percentiles and rankings are illustrative.** There is no validated Indian norm data for these tests.

What is done, partly done and missing is in
[`docs/requirements/HANDBOOK_AUDIT.md`](docs/requirements/HANDBOOK_AUDIT.md) and
[`docs/requirements/REQUIREMENTS_MATRIX.md`](docs/requirements/REQUIREMENTS_MATRIX.md).
