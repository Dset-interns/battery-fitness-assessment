#!/usr/bin/env python3
"""Task A1, step 2: make index.html use the modules written by extract_core_situps.py.

Removes the moved functions from the page, imports them instead, takes the sit-up counting window from the active protocol
profile, and binds the page's language to the shared t(). Asserts every edit, so it refuses to run on a page it does not recognise.
"""
import re, sys, pathlib
ROOT = pathlib.Path(__file__).resolve().parents[2]
HTML = ROOT / "ios/iphone-pwa/index.html"
src = HTML.read_text(); lines = src.split("\n")

def span(name):
    for i, l in enumerate(lines):
        if re.match(rf"^    (async )?function {name}\(", l):
            depth, started, j = 0, False, i
            while True:
                for ch in lines[j]:
                    if ch == "{": depth += 1; started = True
                    elif ch == "}": depth -= 1
                if started and depth == 0: break
                j += 1
            s = i
            while s > 0 and lines[s - 1].startswith("    //"): s -= 1
            return s, j
    sys.exit(f"function {name} not found (already wired?)")

# 1. the sit-up scoring block inside computeAttemptResultCore -> a call
i0 = next(i for i, l in enumerate(lines) if l == '      if (test.key === "sit_ups") {')
depth, j = 0, i0
while True:
    depth += lines[j].count("{") - lines[j].count("}")
    if depth == 0 and j > i0: break
    j += 1
c0 = i0
while lines[c0 - 1].startswith("      //"): c0 -= 1
call = '''      // ---------------- TEST 9: SIT-UPS (scored in src/measure/situps.js; the window comes from the protocol profile) ----------------
      if (test.key === "sit_ups") {
        const windowSec = rules(athlete).sitUpWindowSec;
        if (windowSec == null) {     // only under the Concept Note profile, and only when the registration has no age
          return { valid: false, value: null, unit: "reps", confidence: "RED",
            method: t("Age needed: the counting window depends on the athlete's age", "आयु चाहिए: गिनती की अवधि एथलीट की आयु पर निर्भर है"),
            audit: [{ label: "Age needed", detail: "Register the athlete's age; under the Concept Note profile the sit-up window is 30 s under 12 and 45 s from 12.", valid: false }] };
        }
        return scoreSitUps(ok, windowSec);
      }'''.split("\n")
lines[c0:j + 1] = call

# 2. remove the moved functions and the knee constant
src2 = "\n".join(lines); lines = src2.split("\n")
for name in ("median", "pct", "medianFilter", "P", "vis", "dist2D", "angleDeg", "sideChain", "fail", "evalSitUps", "newLiveSit", "liveSitStep"):
    s, e = span(name)
    del lines[s:e + 1]
    while s < len(lines) and lines[s].strip() == "" and s > 0 and lines[s - 1].strip() == "": del lines[s]       # collapse blank pair
# the page's own t(): replaced by the shared one
s, e = span("t"); del lines[s:e + 1]
src3 = "\n".join(lines)
src3, n = re.subn(r"^    // TEST 9 .*\n(?:    //.*\n)*    const SITUP_KNEE_MAX = .*\n", "", src3, flags=re.M)
if not n: src3, n = re.subn(r"^    const SITUP_KNEE_MAX = .*\n", "", src3, flags=re.M)
assert n == 1, "SITUP_KNEE_MAX line not removed"

# 3. imports at the top of the module script, and the language binding after the state is created
IMPORTS = '''  <script type="module">
    // The measurement logic lives in src/ (tests/ runs it without a browser). The page keeps the screens and the state.
    import { median, pct, medianFilter } from "./src/core/numeric.js";
    import { P, vis, dist2D, angleDeg, sideChain } from "./src/core/geometry.js";
    import { fail } from "./src/core/result.js";
    import { t, bindLang } from "./src/core/i18n.js";
    import { SITUP_KNEE_MAX, evalSitUps, newLiveSit, liveSitStep, scoreSitUps } from "./src/measure/situps.js";
    import { rules } from "./src/protocol/active.js";
'''.rstrip("\n")
assert src3.count('  <script type="module">') == 1
src3 = src3.replace('  <script type="module">', IMPORTS, 1)
m = re.search(r"^    if \(!state\.cameraDistanceM \|\| state\.cameraDistanceM < 1\.2", src3, re.M)
assert m, "state block anchor not found"
src3 = src3[:m.start()] + "    bindLang(() => state.lang);     // the shared t() reads the page's language\n" + src3[m.start():]

# 4. the live counter: window from the profile, shown in the bar
a = 'liveSit = test.key === "sit_ups" ? newLiveSit() : null;'
assert a in src3; src3 = src3.replace(a, 'liveSit = test.key === "sit_ups" ? newLiveSit(rules(athlete).sitUpWindowSec ?? 45) : null;')
a = "const left = S.t0 === null ? 45 : Math.max(0, 45 - (S.lastT - S.t0) / 1000);"
assert a in src3; src3 = src3.replace(a, "const left = S.t0 === null ? S.windowSec : Math.max(0, S.windowSec - (S.lastT - S.t0) / 1000);")
HTML.write_text(src3)
print("wired index.html")
