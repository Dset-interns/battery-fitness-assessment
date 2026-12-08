# Sit-up trace plan: setting the sit-up thresholds from recorded traces (by 11 Dec)

Why: every sit-up threshold is a first value ("tune from validation" in `docs/TUNABLES.md`, section "Sit-ups"). A **debug build** of the app writes, for every sit-up attempt, a CSV of numbers (no image, no name). `tools/validation/situp_replay.mjs` scores that CSV again with other thresholds, so the values can be chosen from real sets without recording again.

**Never any video or photo.** The CSV holds angles, ratios, pixel readings and flags only. Nobody opens, previews, describes or uploads a recording of a person to set these values, and the replay tool refuses a video or photo file. The app's own recording of the attempt stays in the app as always; it is not part of this plan.

## 1. Record (owner, 10 to 20 sets)

1. Build and install the **debug APK** (a release APK writes no trace): `cd app && ./gradlew :webapp:assembleDebug`, then `adb install -r app/webapp/build/outputs/apk/debug/*.apk`. (The debug build copies the folder `ios/iphone-pwa/debug` into its assets; the release build does not, and `npm run hygiene` proves it.)
2. Use **adults only** who have given consent in the app (the consent screen as in the pilot; a minor is not used for this). Register each as a participant code, not a name.
3. For each person: record **Height first** with the camera in the same session (the heel check needs a camera-measured height of this session; a typed height does not count), then the sit-up test: phone side-on, knees bent, partner holding the feet, hands clasped behind the neck, as in the handbook.
4. Record **10 to 20 sets** in total. Mix on purpose, and write the mix down (number of sets of each kind, and for each set the true count by a stopwatch-and-eyes assessor): clean sets; a few with hands off the neck; a few with elbows pushed into the floor to lever up; a few with the elbows not reaching the knees; a few not lying flat between reps.
5. After each set the app saves the trace as `situp_trace_attemptN_<time>.csv` into the phone's **Downloads** folder (a toast says "Saved to Downloads"). The file name carries no name and no id.

## 2. Export (owner)

```
mkdir -p traces
adb shell ls /sdcard/Download | grep situp_trace
adb pull /sdcard/Download/situp_trace_attempt1_<time>.csv traces/
```
(or `for f in $(adb shell ls /sdcard/Download | grep situp_trace | tr -d '\r'); do adb pull /sdcard/Download/$f traces/; done`). Keep a sheet `traces/truth.csv` with one line per trace: `file,true_count,kind` where `kind` is one of `clean,hands_off,pushoff,incomplete,not_flat`. The trace holds the columns `t_ms, post_ok, torso_deg, hip_deg, knee_deg, elbow_knee, wrist_ear, elbow_y, floor_y, torso_px, elbow_fwd, heel_buttock_px, leg_px, wrist_seen, elbow_seen, heel_seen, buttock_seen, phase, event`.

## 3. Replay (exact commands)

At the values in the app now (the baseline):
```
node tools/validation/situp_replay.mjs traces/<file>.csv
```
The flat limit at 20, 24 and 28 degrees (`FLAT_TORSO_MAX_DEG`; the app starts at 20), one trace at a time:
```
node tools/validation/situp_replay.mjs traces/<file>.csv --set FLAT_TORSO_MAX_DEG=20
node tools/validation/situp_replay.mjs traces/<file>.csv --set FLAT_TORSO_MAX_DEG=24
node tools/validation/situp_replay.mjs traces/<file>.csv --set FLAT_TORSO_MAX_DEG=28
```
and for all traces at once:
```
for v in 20 24 28; do for f in traces/*.csv; do node tools/validation/situp_replay.mjs "$f" --set FLAT_TORSO_MAX_DEG=$v > "out_flat${v}_$(basename $f .csv).json"; done; done
```
The other start values, one at a time, the others left at their defaults (the same loop with another `--set`):
- `WRIST_EAR_MAX_RATIO` (app 0.45): try 0.35, 0.45, 0.55, 0.65, 0.85
- `PUSHOFF_TORSO_RISE_DEG` (app 15): try 10, 15, 20, 25
- `ELBOW_FLAT_TOLERANCE_RATIO` (app 0.25): try 0.15, 0.25, 0.35, 0.55
- `TOP_HIP_MAX_DEG` (app 75): try 75, 85, 90
- `ELBOW_KNEE_MAX_RATIO` (app 0.68): try 0.5, 0.68, 0.85
- `HEEL_BUTTOCK_MAX_CM` is the handbook's 30 and is not tuned; only whether the buttocks are found (`buttock_seen`) is looked at.

Several at once: repeat `--set NAME=value` (for example `--set FLAT_TORSO_MAX_DEG=24 --set WRIST_EAR_MAX_RATIO=0.55`). An unknown name is an error. Each run prints one JSON object: `counted`, `fouled`, `incomplete`, `confidence`, `reasons` (codes), and per rep `valid`, `fouls`, `incomplete`, `unverified`.

To tabulate the counts of one setting against the truth sheet:
```
node -e 'const fs=require("fs");for(const l of fs.readFileSync("traces/truth.csv","utf8").trim().split("\n").slice(1)){const [file,t,kind]=l.split(",");const r=JSON.parse(fs.readFileSync("out_flat24_"+file.replace(/\.csv$/,"")+".json","utf8"));console.log([file,kind,t,r.counted,r.counted-Number(t),r.confidence,r.reasons.join(";")].join(","))}'
```

## 4. What to report (numbers only)

For each threshold and each value tried, over **all** traces and per kind: the **sample size** (number of traces and number of true reps), the app's count against the true count (the signed error per set, the mean and the largest), the number of reps wrongly fouled (a clean rep fouled) and wrongly passed (a bad rep counted), how often `SITUP_NEVER_FLAT` rejects a set that has reps, how often each `SITUP_*_UNVERIFIED` and `SITUP_HEEL_GAP_UNVERIFIED` reason appears, and the share of sets where `buttock_seen` is 1. No names, no ids, no image. State the method and the sample size next to every figure, and say plainly when a number rests on only a few sets. Do not claim an accuracy that the sample cannot support.

Also report, for the sets that are clean and have a tape measurement of the heel-to-buttocks distance, that distance against `heel_buttock_px` times the scale of the set (the leg length: `0.475 * height_cm / leg_px`), to see how far the outline-based buttocks are from the tape.

## 5. Setting the final values (by 11 Dec)

1. 10 Dec: record and export the traces; run the replays above and write the numbers in `docs/validation/SITUP_TRACE_RESULTS.md` (numbers, method, sample size).
2. For each threshold choose the value that gives the smallest count error on the clean sets while fouling no clean rep and still catching the shown fouls; if two values tie, take the looser one for a limit that cancels reps (`FLAT_TORSO_MAX_DEG`, `WRIST_EAR_MAX_RATIO`, `PUSHOFF_TORSO_RISE_DEG`, `ELBOW_FLAT_TOLERANCE_RATIO`, `ELBOW_KNEE_MAX_RATIO`), because a wrongly cancelled rep costs the athlete a point and a missed foul can be caught by the assessor.
3. 11 Dec: change the constants in `src/measure/situpCounter.js`, update the pinned values in `tests/measure/situpRules.test.js` and the rows of `docs/TUNABLES.md` (status "set from validation, n = sets, date" instead of "tune from validation"), run `npm run verify`, commit. A threshold that the sample cannot decide keeps its value and its status.
4. If the sample is too small to decide a value, say so in the results file; do not fill the gap with a guess.
