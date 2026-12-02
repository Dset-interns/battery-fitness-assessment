# Project rules for Claude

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
- Do not re-read `ios/iphone-pwa/index.html` whole. Use grep and read line ranges around the code you need.
- Keep subagent prompts small: give the exact files, functions and acceptance tests, not the whole history.
- In the daily report, add the tokens used per delegated job.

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
- Every threshold is a named constant with its source cited (clause, ruling, or `docs/TUNABLES.md` entry).
- Every non-green result carries a reason code. Results are stored as structured data and translated only at render
  time.
- No empty catch blocks. Failures give a bilingual user message and a structured log entry. Integrity, signing and
  consent fail closed.
- Update `docs/REQUIREMENTS_MATRIX.md` in the same commit as the code it covers.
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
