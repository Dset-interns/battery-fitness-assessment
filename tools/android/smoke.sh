#!/usr/bin/env bash
# adb smoke test of the DEBUG build on a connected Android phone: launch time against the 3 s budget, no crash, and the two pilot CSV files
# saved through the real Android bridge (they must appear in Downloads). Prints numbers and pass/fail lines; no pictures.
#
#   tools/android/smoke.sh [adb-serial]
#
# Needs: the debug APK (cd app && ./gradlew :webapp:installDebug, or adb install -r app/webapp/build/outputs/apk/debug/*.apk; NOT -g, this phone refuses it),
# USB debugging on, the phone unlocked. The WebView of the debug build is driven over adb forward by tools/android/webview_smoke.mjs.
set -euo pipefail
ADB="${ANDROID_HOME:-$HOME/Library/Android/sdk}/platform-tools/adb"
SER=(); [ -n "${1:-}" ] && SER=(-s "$1")
PKG=com.batteryfitness.app
ACT="$PKG/com.batteryfitness.webapp.WebAppActivity"
HERE="$(cd "$(dirname "$0")" && pwd)"
fail=0
ok()  { echo "ok    $*"; }
bad() { echo "FAIL  $*"; fail=1; }
command -v "$ADB" >/dev/null || { echo "adb not found at $ADB (set ANDROID_HOME)"; exit 1; }
"$ADB" "${SER[@]}" get-state >/dev/null 2>&1 || { echo "No phone found. Connect it with USB debugging on."; exit 1; }
"$ADB" "${SER[@]}" shell pm list packages | grep -q "package:$PKG\$" || { echo "The debug APK is not installed on the phone."; exit 1; }
MODEL="$("$ADB" "${SER[@]}" shell getprop ro.product.model | tr -d '\r')"
echo "Phone: $MODEL, Android $("$ADB" "${SER[@]}" shell getprop ro.build.version.release | tr -d '\r')"

"$ADB" "${SER[@]}" shell input keyevent KEYCODE_WAKEUP >/dev/null || true
"$ADB" "${SER[@]}" logcat -c
"$ADB" "${SER[@]}" shell am force-stop "$PKG"
# Cold start: `am start -W` waits for the first frame and reports TotalTime in ms.
TOTAL="$("$ADB" "${SER[@]}" shell am start -W -n "$ACT" | tr -d '\r' | awk -F': ' '/TotalTime/ {print $2}')"
echo "cold start TotalTime: ${TOTAL:-?} ms (budget 3000 ms, S-PERF.1)"
if [ -n "${TOTAL:-}" ] && [ "$TOTAL" -lt 3000 ]; then ok "launch under 3 s"; else bad "launch over 3 s or not measured"; fi
sleep 5
if "$ADB" "${SER[@]}" shell pidof "$PKG" >/dev/null; then ok "app still running after 5 s"; else bad "app is not running (crashed?)"; fi
if "$ADB" "${SER[@]}" logcat -d | grep -q "FATAL EXCEPTION"; then bad "FATAL EXCEPTION in the log"; else ok "no fatal exception in the log"; fi

# The pilot CSV files through the Android bridge: remove old ones, press both buttons in the real WebView, look in Downloads.
"$ADB" "${SER[@]}" shell 'rm -f /sdcard/Download/bfa_pilot_results_*.csv /sdcard/Download/bfa_reference_template_*.csv' || true
"$ADB" "${SER[@]}" forward tcp:9222 "localabstract:webview_devtools_remote_$("$ADB" "${SER[@]}" shell pidof "$PKG" | tr -d '\r ')" >/dev/null
if node "$HERE/webview_smoke.mjs"; then ok "WebView checks (state seeded, both CSV buttons pressed, test screen time)"; else bad "WebView checks failed (see above)"; fi
"$ADB" "${SER[@]}" forward --remove tcp:9222 >/dev/null || true
for f in bfa_pilot_results bfa_reference_template; do
  if "$ADB" "${SER[@]}" shell "ls /sdcard/Download/${f}_*.csv" 2>/dev/null | grep -q csv; then ok "$f file is in Downloads"; else bad "$f file is NOT in Downloads"; fi
done
[ "$fail" = 0 ] && echo "adb smoke passed" || { echo "adb smoke FAILED"; exit 1; }
