# Fixes after senior round 2 (orchestrator, 11 Dec)

| Finding | Fix | Test |
|---|---|---|
| R2-2 MAJOR: the http refusal could be bypassed (`http://evil.com\@localhost`, `http://134744072`, `http://0x08080808`) | `checkServerUrl` takes the host from `new URL()`, the parser fetch uses, never from its own text rules | `tests/sync/serverUrl.test.js` (bypass cases refused; spellings of localhost and private ranges still allowed) |
| R2-3 MINOR: migration 0002 edited in place | 0002 restored; new revision 0003 widens 120 to 300; downgrade refused while any value is longer than 120 | `backend/tests/test_migrations.py` (heads and chain), `test_crypto.py` |
| R2-4 MINOR: a past-due item skipped by a run could cause a rerun every second | `delayAfterRun` considers only items whose time is still ahead; due items are left to the 30 s timer | `tests/sync/schedule.test.js` |
| R2-5 MINOR: a refused athlete was re-sent every 30 s tick for ever, and the run said "Everything is sent." | the fingerprint at the refusal is remembered (`state.sync.refused`, `src/sync/refusals.js`); automatic runs skip it until the athlete changes; "Sync now" always retries; a run with refusals reports them (the server's reasons, no names) | `tests/sync/refusals.test.js`, runner test, page wiring tests |
| R2-6 NIT: stale plaintext-key warning wording | reworded | `test_crypto.py` |
| R2-1 MAJOR: Height smoothing lowers the spread (the green-band rule is not unaffected) | NOT fixed here: owner decision (A: smoother display-only, spread and band identical to the frozen build; B: raw spread carried per frame, needs a timing check on the Narzo; or switch off) | |
