# Sit-up trace plan: setting the sit-up thresholds from recorded traces (by 11 Dec)

Why: every sit-up threshold is a first value ("tune from validation" in `docs/development/TUNABLES.md`, section "Sit-ups"). A **debug build** of the app writes, for every sit-up attempt, a CSV of numbers (no image, no name, no id). The file is not anonymous in the full sense: it holds **body measurements** of a consenting adult (angles, pixel lengths of the leg and torso and a scale in cm per pixel, from which the height can be estimated). Keep the files private: **off any shared drive, not in the repository** (`validation_work/` and `situp_trace_*.csv` are in `.gitignore`), delete them when the values are set. `tools/validation/situp_replay.mjs` scores that CSV again with other thresholds, so the values can be chosen from real sets without recording again.

**Never any video or photo.** The CSV holds angles, ratios, pixel readings and flags only. Nobody opens, previews, describes or uploads a recording of a person to set these values, and the replay tool refuses a video or photo file. The app's own recording of the attempt stays in the app as always; it is not part of this plan.

## 1. Record (owner, 10 to 20 sets)

1. Build and install the **debug APK** (a release APK writes no trace): `cd app && ./gradlew :webapp:assembleDebug`, then `adb install -r app/webapp/build/outputs/apk/debug/*.apk`. (The debug build copies the folder `web/debug` into its assets; the release build does not, and `npm run hygiene` proves it.)
2. Use **adults only** who have given consent in the app (the consent screen as in the pilot; a minor is not used for this). Register each as a participant code, not a name.
3. For each person: record **Height first** with the camera in the same session (the heel check needs a camera-measured height of this session; a typed height does not count), then the sit-up test: phone side-on, knees bent, partner holding the feet, hands clasped behind the neck, as in the handbook.
4. Record **10 to 20 sets** in total. Mix on purpose, and write the mix down (number of sets of each kind, and for each set the true count by a stopwatch-and-eyes assessor): clean sets; a few with hands off the neck; a few with elbows pushed into the floor to lever up; a few with the elbows not reaching the knees; a few not lying flat between reps.
5. After each set the app saves the trace as `situp_trace_attemptN_<time>.csv` into the phone's **Downloads** folder (a toast says "Saved to Downloads"). The file name carries no name and no id.

## 2. Export (owner)

All work files go under `validation_work/` (ignored by git), in the repository root:
```
mkdir -p validation_work/traces validation_work/out
adb shell ls /sdcard/Download | grep situp_trace
adb pull /sdcard/Download/situp_trace_attempt1_<time>.csv validation_work/traces/
```
(or, for all of them: `for f in $(adb shell ls /sdcard/Download | grep situp_trace | tr -d '\r'); do adb pull /sdcard/Download/$f validation_work/traces/; done`). Keep the truth sheet at `validation_work/truth.csv` (not inside `traces/`): one line per trace, with this header line first: `file,true_count,kind`, where `file` is the trace's file name and `kind` is one of `clean,hands_off,pushoff,incomplete,not_flat`. The trace holds the columns `t_ms, post_ok, torso_deg, hip_deg, knee_deg, elbow_knee, wrist_ear, elbow_y, floor_y, torso_px, elbow_fwd, heel_buttock_px, leg_px, wrist_seen, elbow_seen, heel_seen, buttock_seen, phase, event`, and a header line with the window, the time of "go" and the scale in cm per pixel.

## 3. Replay (exact commands)

Run from the repository root. At the values in the app now (the baseline), one trace:
```
node tools/validation/situp_replay.mjs validation_work/traces/<file>.csv
```
The flat limit at 20, 24 and 28 degrees (`FLAT_TORSO_MAX_DEG`; the app starts at 20), one trace at a time:
```
node tools/validation/situp_replay.mjs validation_work/traces/<file>.csv --set FLAT_TORSO_MAX_DEG=20
node tools/validation/situp_replay.mjs validation_work/traces/<file>.csv --set FLAT_TORSO_MAX_DEG=24
node tools/validation/situp_replay.mjs validation_work/traces/<file>.csv --set FLAT_TORSO_MAX_DEG=28
```
One shell function sweeps one threshold over a list of values and every trace (it works in bash and in zsh, the macOS default); paste it once, then call it once per threshold. It writes `validation_work/out/<NAME>_<value>_<trace>.json`, reads only `situp_trace_*.csv` (never the truth sheet) and prints `FAILED <file>` for a trace the tool refuses:
```
replay_sweep() { name=$1; shift; for v in "$@"; do for f in validation_work/traces/situp_trace_*.csv; do node tools/validation/situp_replay.mjs "$f" --set "$name=$v" > "validation_work/out/${name}_${v}_$(basename "$f" .csv).json" || echo "FAILED $f"; done; done; }
```
The calls (the first value of each is the app's own value, the baseline):
```
replay_sweep FLAT_TORSO_MAX_DEG 20 24 28
replay_sweep WRIST_EAR_MAX_RATIO 0.45 0.35 0.55 0.65 0.85
replay_sweep PUSHOFF_TORSO_RISE_DEG 15 10 20 25
replay_sweep ELBOW_FLAT_TOLERANCE_RATIO 0.25 0.15 0.35 0.55
replay_sweep TOP_HIP_MAX_DEG 75 85 90
replay_sweep ELBOW_KNEE_MAX_RATIO 0.68 0.5 0.85
```
`HEEL_BUTTOCK_MAX_CM` is the handbook's 30 and is not tuned; only whether the buttocks are found (`buttock_seen`) is looked at.

Several at once: repeat `--set NAME=value` (for example `--set FLAT_TORSO_MAX_DEG=24 --set WRIST_EAR_MAX_RATIO=0.55`). An unknown name is an error. Each run prints one JSON object: `counted`, `fouled`, `incomplete`, `confidence`, `reasons` (codes), and per rep `valid`, `fouls`, `incomplete`, `unverified`.

To tabulate one setting (here `FLAT_TORSO_MAX_DEG` at 24) against the truth sheet:
```
node -e 'const fs=require("fs");const N="FLAT_TORSO_MAX_DEG",V="24";for(const l of fs.readFileSync("validation_work/truth.csv","utf8").trim().split("\n").slice(1)){const [file,t,kind]=l.split(",");const r=JSON.parse(fs.readFileSync("validation_work/out/"+N+"_"+V+"_"+file.replace(/\.csv$/,"")+".json","utf8"));console.log([file,kind,t,r.counted,r.counted-Number(t),r.confidence,r.reasons.join(";")].join(","))}'
```

## 4. What to report (numbers only)

For each threshold and each value tried, over **all** traces and per kind: the **sample size** (number of traces and number of true reps), the app's count against the true count (the signed error per set, the mean and the largest), the number of reps wrongly fouled (a clean rep fouled) and wrongly passed (a bad rep counted), how often `SITUP_NEVER_FLAT` rejects a set that has reps, how often each `SITUP_*_UNVERIFIED` and `SITUP_HEEL_GAP_UNVERIFIED` reason appears, and the share of sets where `buttock_seen` is 1. No names, no ids, no image. State the method and the sample size next to every figure, and say plainly when a number rests on only a few sets. Do not claim an accuracy that the sample cannot support.

Also report, for the sets that are clean and have a tape measurement of the heel-to-buttocks distance, that distance against `heel_buttock_px` times the scale of the set (the leg length: `0.475 * height_cm / leg_px`), to see how far the outline-based buttocks are from the tape.

## 5. Setting the final values (by 11 Dec)

1. 10 Dec: record and export the traces; run the replays above and write the numbers in `docs/field/SITUP_TRACE_RESULTS.md` (numbers, method, sample size).
2. For each threshold choose the value that gives the smallest count error on the clean sets while fouling no clean rep and still catching the shown fouls; if two values tie, take the looser one for a limit that cancels reps (`FLAT_TORSO_MAX_DEG`, `WRIST_EAR_MAX_RATIO`, `PUSHOFF_TORSO_RISE_DEG`, `ELBOW_FLAT_TOLERANCE_RATIO`, `ELBOW_KNEE_MAX_RATIO`), because a wrongly cancelled rep costs the athlete a point and a missed foul can be caught by the assessor.
3. 11 Dec: change the constants in `src/tests/sit-ups/counter.js`, update the pinned values in `tests/fitness/sit-ups/situpRules.test.js` and the rows of `docs/development/TUNABLES.md` (status "set from validation, n = sets, date" instead of "tune from validation"), run `npm run verify`, commit. A threshold that the sample cannot decide keeps its value and its status.
4. If the sample is too small to decide a value, say so in the results file; do not fill the gap with a guess.
