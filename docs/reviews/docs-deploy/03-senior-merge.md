# Senior review: merge chores on job/docs-deploy (HEAD 6e08e16)

Scope: the merge of dev-hemanth (b1bdb1a) and the chores after it. Docs only. `npm run verify` not re-run (orchestrator: green).

## (a) Known Issue numbers: OK
Headings in docs/Known_Issues.md: KI-010 signature image orphan, KI-011 attempts recount, KI-012 clasped fingers, KI-013/014 Sit and Reach, KI-015/016 jumps, KI-017 `POST /v1/media`, KI-018 withdrawal leaves a partial upload, KI-019 container images unconfirmed.
- Job items now say 017/018/019 everywhere checked: LLD.md:722 and 727 (KI-017), 731 (KI-018), TIERS.md:14 (KI-017), backend/README.md:81 (KI-019), matrix FSR-4.2.API and U-ANS.29 (KI-017), U-SYNC.17 and the Dockerfile row (KI-019).
- Remaining KI-012 uses (MODEL_CARDS.md:52, tests/situps/situp_round2_docs.test.js:12, matrix rows K-9.5, K-9.13, K-9.15) mean clasped fingers: correct. Matrix KI-013/014/015 uses match the Sit and Reach and jump items.
- No stale KI-010/011/012 left that means a job item in docs, backend or tests.
- Historic, not edited: docs/reviews/docs-deploy/01 and 02 keep the old numbers. Also docs/daily/2026-12-03.md:42, 2026-12-04.md:128 (old job numbers, historic, fine).
- NIT (dev-hemanth file, not this job): docs/daily/2026-12-08.md:39 cites "KI-010" for the attempts recount; the recount is KI-011 (KI-010 is the signature orphan). Fix on dev-hemanth in the next daily report; not a gate here.

## (b) Matrix JSON: OK
622 ids in the merge, 622 unique, equal to dev-hemanth (622) and the job (622); union has none missing and none extra. No `||` and no conflict markers in the JSON, the docs or the test. Field check against the common base: every field changed on one side only is kept (the job's `code` and `tests` edits are superseded by dev-hemanth's newer line numbers and lists, as expected); FSR-4.2.5 `evidence` (both sides edited) keeps both sentences; `code` and `tests` lists differ from dev-hemanth only in order or in the job's bare-file form (`backend/app/main.py` for `main.py:88`), which is intended.

## (c) HLD and LLD: OK
src/core/reasons.js and src/core/migrate.js exist (under ios/iphone-pwa/) and are imported by the page (index.html:489-490). The HLD and LLD statements "structured results built, `resultSchema` 2, KI-007 fixed, KI-009 for the migration" are true; KI-007 and KI-009 headings exist. stateStore.js exists but index.html does not import it; HLD:167 and LLD:21 and 97 still say it is **planned** and that the page keeps one `localStorage` string: true. No new claim found.

## (d) tests/project/hygiene.test.js: OK
Both blocks are intact: `trackedSymlinks` (import and three tests, from the job) and the `STEP2 J-E` sit-up trace block (dev-hemanth). Diff to dev-hemanth is the symlink block and its import only.

## (e) sw.js v24
Not in the stated check list; consistent with the stateStore file entering the cached list.

No BLOCKER, MAJOR or MINOR findings. One NIT outside this job (above).

APPROVED
