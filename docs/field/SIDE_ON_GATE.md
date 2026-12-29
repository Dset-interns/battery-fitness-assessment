# Vertical jump: the live check turns red when the athlete stands side-on

Status: **proposed, needs the owner**. It changes `evalJump`, which is frozen against `measurement-freeze-2026-12-13`
(`tests/project/scoring_frozen.test.js`), so it is not on the `fps-base-sinan` branch. Re-tag (13b) if accepted.

## What was seen (test phone, 13 Dec)
Standing side-on to the wall, as handbook Test 4 asks (V4.3, "stand side-wise against the marked wall"), the live screen turned red
("Full body needed"); standing front-on it was green. A front-on athlete is then only amber for not being side-on.

## Why
`evalJump` returns `GATE_FULL_BODY` unless **both** shoulders, hips, knees and ankles have visibility 0.45 or more. Side-on, the far side is
hidden behind the near side, so the pose model reports it with low visibility. The check asks for the opposite of the handbook pose.

## Proposed change (about 8 lines)
In `evalJump`, replace the loop over `[11, 12, 23, 24, 25, 26, 27, 28]` with: the side with the clearer points must be seen at 0.45 or more, and the
far side only at 0.15 or more (its position is still estimated by the model, which is what the rest of `evalJump` uses).

```js
const leftSum = [11, 23, 25, 27].reduce((s, i) => s + (lm[i]?.visibility ?? 0), 0), rightSum = [12, 24, 26, 28].reduce((s, i) => s + (lm[i]?.visibility ?? 0), 0);
const near = leftSum >= rightSum ? [11, 23, 25, 27] : [12, 24, 26, 28], far = leftSum >= rightSum ? [12, 24, 26, 28] : [11, 23, 25, 27];
for (const [ids, min] of [[near, 0.45], [far, 0.15]]) for (const i of ids) if (!vis(lm, i, min)) return fail(/* unchanged */);
```

## What to check after
Side-on, the screen is green; front-on, it is still green but amber at scoring (unchanged). Compare a few jumps with a tape measure on the field days.
The numbers behind each attempt are in `meta.why` and the rule-by-rule report (`src/tests/vertical-jump/checklist.js`).
