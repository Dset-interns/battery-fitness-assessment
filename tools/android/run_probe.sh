#!/usr/bin/env bash
# Runs the device probe inside the real WebView of the DEBUG build on a connected Android phone, and saves the numbers.
#
#   tools/android/run_probe.sh [adb-serial]
#
# Needs: the debug APK installed (cd app && ./gradlew :webapp:installDebug, or adb install -r), USB debugging on, the phone unlocked.
# The phone asks for the camera once: tap Allow. The probe takes about 40 s. It writes tools/android/results/probe-<model>-<time>.json
# and prints a summary. The file holds device numbers only: no pictures, no names.
set -euo pipefail
ADB="${ANDROID_HOME:-$HOME/Library/Android/sdk}/platform-tools/adb"
SER=(); [ -n "${1:-}" ] && SER=(-s "$1")
PKG=com.batteryfitness.app
HERE="$(cd "$(dirname "$0")" && pwd)"; mkdir -p "$HERE/results"
command -v "$ADB" >/dev/null || { echo "adb not found at $ADB (set ANDROID_HOME)"; exit 1; }
"$ADB" "${SER[@]}" get-state >/dev/null 2>&1 || { echo "No phone found. Connect it with USB debugging on."; exit 1; }
"$ADB" "${SER[@]}" shell pm list packages | grep -q "package:$PKG\$" || { echo "The debug APK is not installed on the phone."; exit 1; }
MODEL="$("$ADB" "${SER[@]}" shell getprop ro.product.model | tr -d '\r' | tr ' /' '__')"
ANDROID="$("$ADB" "${SER[@]}" shell getprop ro.build.version.release | tr -d '\r')"
echo "Phone: $MODEL, Android $ANDROID. Starting the probe. Tap Allow if the phone asks for the camera."
"$ADB" "${SER[@]}" shell input keyevent KEYCODE_WAKEUP >/dev/null || true
"$ADB" "${SER[@]}" shell am force-stop "$PKG"
"$ADB" "${SER[@]}" logcat -c
"$ADB" "${SER[@]}" shell am start -n "$PKG/com.batteryfitness.webapp.WebAppActivity" --es page probe.html >/dev/null
for i in $(seq 1 90); do
  sleep 2
  if "$ADB" "${SER[@]}" logcat -d 2>/dev/null | grep -q "PROBE_DONE"; then break; fi
  [ "$i" = 90 ] && { echo "Timed out after 3 minutes. Was the camera permission allowed?"; exit 2; }
done
OUT="$HERE/results/probe-$MODEL-$(date +%Y%m%d-%H%M).json"
"$ADB" "${SER[@]}" logcat -d | python3 - "$OUT" "$MODEL" "$ANDROID" <<'PY'
import base64, json, re, sys
out, model, android = sys.argv[1:4]
parts = {}
for line in sys.stdin:
    m = re.search(r'PROBE_B64 (\d+)/(\d+) ([A-Za-z0-9+/=]+)', line)
    if m: parts[int(m.group(1))] = (int(m.group(2)), m.group(3))
if not parts: sys.exit("No probe output found in the log.")
total = next(iter(parts.values()))[0]
missing = [i for i in range(1, total + 1) if i not in parts]
if missing: sys.exit(f"Log is missing parts {missing}; run again.")
data = json.loads(base64.b64decode("".join(parts[i][1] for i in range(1, total + 1))).decode("utf-8"))
data["device"] = {"model": model, "android": android}
json.dump(data, open(out, "w"), indent=1)
e, c, r, s, p = data.get("environment", {}), data.get("camera", {}), data.get("recorder", {}), data.get("storage", {}), data.get("pose", {})
print("\nSaved", out)
print(f"WebView Chrome {e.get('webviewChrome')} | memory {e.get('deviceMemoryGB')} GB | cores {e.get('cores')} | WebGL2 {e.get('webgl2')}")
for k, name in (("p720_30", "720p30 (the app)"), ("p1080_30", "1080p30"), ("p720_60", "720p60")):
    d = c.get(k, {}); dv = d.get("delivered") or {}
    if "delivered" not in d: print(f"camera {name}: {d.get('error')}"); continue
    print(f"camera {name}: delivered {dv.get('width')}x{dv.get('height')} setting {dv.get('frameRate')} fps, measured {d.get('measuredFps')} fps, "
          f"open {d.get('timeToOpenMs')} ms, first frame {d.get('timeToFirstFrameMs')} ms | 720p30 {d.get('meets720p30')} 1080p30 {d.get('meets1080p30')} 720p60 {d.get('meets720p60')}")
print("recorder: app would pick", repr(r.get("chosenByApp")), "| containers:", [(t.get("mime"), t.get("container")) for t in r.get("trials", []) if "mime" in t])
ls = (s.get("localStorage") or {}).get("writableChars")
print("storage: localStorage writable chars", ls, "| quota", (s.get("estimate") or {}).get("quotaMB"), "MB")
print("pose:", p.get("usedFirst"), [(a.get("model"), a.get("delegate"), a.get("msPerFrameMedian")) for a in p.get("attempts", [])])
PY
