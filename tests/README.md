# The tests

Two kinds: **unit tests** here (one function or one rule at a time, no browser) and **browser tests** in
[`e2e/tests/`](../e2e/tests) (the whole app in Chrome, with a made-up athlete in front of a made-up camera). No test
opens a photo or a video of a person: every picture and every body is made up in the test itself.

## Where is what

| Folder            | What it checks                                                                                                    |
| ----------------- | ----------------------------------------------------------------------------------------------------------------- |
| `fitness/<test>/` | One fitness test: its measuring, guide, rules and result. `runs/` holds the three runs, `shared/` what all share. |
| `measuring/`      | `camera/` and `vision/`: finding the sheet, the body and the size in a picture.                                   |
| `rules/`          | `protocol/` (the handbook's numbers) and `scoring/` (attempts, best, green or amber).                             |
| `data/`           | `storage/`, `sync/`, `integrity/`, and `planned/` for the parts the app does not use yet.                         |
| `screens/`        | `pages/`, `look/` (parts, colours, motion), `navigation/`, `report/`.                                             |
| `wiring/`         | Are the parts connected in the page? These read the app's code as text.                                           |
| `project/`        | Order, versions, documents, helper programs, offline and privacy checks.                                          |
| `helpers/`        | Made-up athletes, pictures and phones that several tests use.                                                     |

Browser tests: `pages/` (screens and reports), `recording/` (the camera and a whole recording), `data/` (saving,
sending, no network).

`pageScorer*.test.js` run a test through the page's own scoring function; the other files call one module directly.

## Running them

```bash
npm run check                           # after a change: only the tests of the files you changed
npx vitest run tests/fitness/height     # one folder, a few seconds
npm test                                # all unit tests
npm run e2e                             # all browser tests
npx playwright test -c e2e/playwright.config.mjs --project=together e2e/tests/pages   # some browser tests
npm run verify                          # everything except the browser tests, before a commit
```

`verify` runs the unit tests once. The check of the requirements list uses those results again when nothing was changed
since, and runs the tests itself when something was.

## Adding a test

- Put it in the folder of the thing it checks, named `likeThis.test.js` (browser: `like-this.spec.mjs`), with a first
  line that says what it covers. `project/testOrder.test.js` checks this.
- Call the function and check its answer. Only when that is not possible, check the wiring as text, in `wiring/`.
- Make a large picture once (`helpers/kept.js`), and start several programs side by side (`helpers/cli.js`).
- Put back what you change on a global object (`afterEach`): test files share a process.
- The requirements list names tests by their title: after renaming one, run `npm run matrix:check`.
