# Project rules for Claude

## Where things are
- **Read `web/MAP.md` first.** It names every file of the app with one line each, by folder. Open only the file it points to.
- The app is `web/`: `src/tests/<fitness test>/` holds everything about one test, `src/scoring/texts/` the sentences of the results,
  `src/capture/` the camera screen, `src/ui/screens/` the pages, `src/app/actions/` what each button does.
- A new file starts with one line that says what it is for; then run `npm run map`.
- Tests: `tests/README.md` says what is where and how to run them.
- Outside the app: `README.md` lists the folders, `tools/README.md` the helper programs, `docs/README.md` the documents.
- `planned/` holds two finished parts that the app does not use yet (one record per athlete, file encryption).
- `tests/project/structure.test.js` keeps the order: rules never import screens or the camera, no fitness test imports another, files up to 300
  lines, functions up to 60, lines up to 120. Its lists of older, longer files and functions may only get shorter.

## How much to test
Never run more than the change needs, and never all tests after a small change.
- Look only (colour, text, spacing, a button): run nothing; the user looks at it.
- Measuring, scoring, saving or other logic: `npm run check` (only the tests of the changed files).
- Camera or recording screens: also that one browser test from `e2e/tests/recording/`.
- Before a commit: `npm run verify` once (about 1 minute).
- Before a push or an app version for others: `npm run e2e` once (about 9 minutes), in the background. Many changes share one run.

## Subagent model policy
- **Haiku** (pass `model: "haiku"`): mechanical jobs only. Type-error clean-ups with no logic change, regenerating
  files from a source (OpenAPI, schema dumps, matrix reports), formatting and lint fixes, renames, and doc formatting.
- **Sonnet** (the default): anything touching measurement, protocol rules, integrity and signing, storage, sync,
  security, test design (unit, property, e2e), refactors that change data shapes, and any review.
- After any Haiku job: run `npm run verify` and review the diff yourself before committing. If a Haiku job fails
  twice, redo it on Sonnet.
- The first Haiku job is a trial: report its token use and whether the diff needed fixes, so we can judge whether
  quality holds.

## Token hygiene
- Run test suites directly with Bash, not through a subagent. Read only the summary and the failures.
- Never read `docs/requirements/REQUIREMENTS_MATRIX.md`, `docs/requirements/HANDBOOK_AUDIT.md` or `docs/development/TUNABLES.md` whole. Use grep and
  line ranges. Update matrix and audit rows with a small script that edits only the target rows.
- **One agent at a time.** Never run two agents in parallel. Finish (or stop cleanly) before starting the next, so a usage cut-off never loses
  half-done work.
- **Main session first.** Developer work for small and medium tasks (UX minimum, merge chores, fix rounds under ~200 changed lines) is done in the
  main session, which already has context. Subagents are for independent reviews (senior, CTO) and large developer jobs only.
- **Reviews.** The orchestrator runs `npm run verify` once on the branch and passes the summary to the reviewer. Reviewers do not re-run verify or
  simulations and do not run Playwright. Reviewers read the diff plus the tests for the changed functions only, and try at most 2 mutants. The full
  Playwright set runs once per merge batch, on an idle machine, by the orchestrator.
- **CTO.** One combined gate per merge batch (opus). It reads only the 01/02 review files, `git diff --stat`, and the changed functions it chooses to
  open. Output: at most one page plus the field test brief.
- **Chores** (KI renumbering, `sw.js` cache version, reason-code classification, citation fixes): main session or Haiku, done by script.
- **Reports to the owner:** at most 10 lines per step (what changed, verify result, decisions needed). Full detail goes in the daily report file only.
  Do not report timer or notification events.
- Keep subagent briefs small: name the files, functions and acceptance tests; point to files instead of pasting text; no history.
- In the daily report, log the tokens used per delegated job and flag any job over 150k.

## Hard rules (never break)
- Never open, decode, preview, describe or upload any video or photo of a person, and never send one to any cloud or AI
  service. Doing so disqualifies the team (Concept Note 7.1). Real footage is analysed only by local scripts the team
  runs, which print numbers only. Automated tests use synthetic data only.
- Never invent accuracy numbers, tolerances or claims. Report measured results only, with the method and sample size.
- Commits: small and logical, no AI attribution lines, never commit with `npm run verify` red. Push to `dev-hemanth` at
  the end of each day. No force-push, no tags and no history rewrites without the owner's approval.
- No secrets, keystores or APKs in the repo.

## Sources of truth (in this order where they conflict)
1. Hackathon Conflict Rulings (C01–C59)
2. SAI "Talent Hunt – KHOJ, October 2026" handbook
3. Final Submission Requirements and Concept Note v3.0

Conflicts sit behind the protocol profile switch in `src/protocol` (default `KHOJ_2026`). Never hard-code a protocol rule
outside it.

## Engineering standards
- Measurement functions are pure (no DOM, clock or global state); the page only wires them together.
- Every threshold is a named constant with its source cited (clause, ruling, or `docs/development/TUNABLES.md` entry).
- Every non-green result carries a reason code. Results are stored as structured data and translated only at render
  time.
- No empty catch blocks. Failures give a bilingual user message and a structured log entry. Integrity, signing and
  consent fail closed.
- Update `docs/requirements/REQUIREMENTS_MATRIX.md` in the same commit as the code it covers.
- A regression test comes first for every bug fix.
- Long subagent jobs run on their own branch in a separate git worktree (`git worktree add ../bfa-<job> -b job/<job>`).
  The main working tree stays green at all times. A job merges into `dev-hemanth` only after `npm run verify` is green on
  its branch and the diff has been reviewed. Delete the worktree and the branch after merging.

## Review chain
Every implementation task: developer → senior-developer (loop until APPROVED) → cto → merge only on "APPROVED TO MERGE".
The main session orchestrates: it splits work into tasks, starts each in its own worktree, passes review files between
agents, merges approved branches, and pushes daily. Mechanical jobs (lint, type clean-up, regenerating files) may skip the
CTO step but not the senior review.
Keep review files in the repo; they are evidence for the evaluators that the code was reviewed.
