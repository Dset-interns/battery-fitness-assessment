#!/usr/bin/env python3
"""Task A1, step 1: copy the shared helpers and the sit-up logic out of index.html into modules, unchanged.

Writes ios/iphone-pwa/src/core/*.js and src/measure/situps.js. Does NOT touch index.html (wire.py does that, step 2), so the
characterisation tests keep guarding the shipped code while the modules are checked against the same expected values.
"""
import re, sys, pathlib
ROOT = pathlib.Path(__file__).resolve().parents[2]
HTML = ROOT / "ios/iphone-pwa/index.html"
OUT = ROOT / "ios/iphone-pwa/src"
src = HTML.read_text()
lines = src.split("\n")

def block(name):
    """(start, end) 0-based line range of a top-level function incl. the comment lines directly above it."""
    for i, l in enumerate(lines):
        if re.match(rf"^    (async )?function {name}\(", l):
            depth, started, j = 0, False, i
            while j < len(lines):
                for ch in lines[j]:
                    if ch == "{": depth += 1; started = True
                    elif ch == "}": depth -= 1
                if started and depth == 0: break
                j += 1
            s = i
            while s > 0 and lines[s - 1].startswith("    //"): s -= 1
            return s, j
    sys.exit(f"function {name} not found")

def text(name, export=True):
    s, e = block(name)
    body = [l[4:] if l.startswith("    ") else l for l in lines[s:e + 1]]
    if export:
        for k, l in enumerate(body):
            if re.match(r"(async )?function ", l): body[k] = "export " + l; break
    return "\n".join(body)

HEAD = "// Moved unchanged from ios/iphone-pwa/index.html by tools/refactor/extract_core_situps.py (task A1).\n"
(OUT / "core").mkdir(parents=True, exist_ok=True); (OUT / "measure").mkdir(parents=True, exist_ok=True)

(OUT / "core/numeric.js").write_text(HEAD + "// Plain numeric helpers: no page, no state, no DOM.\n\n" + "\n\n".join(text(n) for n in ("median", "pct", "medianFilter")) + "\n")
(OUT / "core/geometry.js").write_text(HEAD + "// Pose-landmark geometry. Landmarks are normalised {x, y, visibility}; W and H turn them into pixels.\n\n" +
    "\n\n".join(text(n) for n in ("P", "vis", "dist2D", "angleDeg", "sideChain")) + "\n")
(OUT / "core/result.js").write_text(HEAD + "\n" + text("fail") + "\n")
(OUT / "core/i18n.js").write_text('''// The page's t(en, hi) as a module, so measurement code can word its messages without importing the page.
// The page calls bindLang(() => state.lang) once; until then (and in tests) the language is English.
let getLang = () => "en";
export const bindLang = fn => { getLang = fn; };
export const t = (en, hi) => (getLang() === "hi" && hi ? hi : en);
''')

# ---- sit-ups --------------------------------------------------------------------------------------------
m = re.search(r"^    const SITUP_KNEE_MAX = .*$", src, re.M); knee = m.group(0)[4:]
ev = text("evalSitUps"); live1 = text("newLiveSit"); live2 = text("liveSitStep")
# The one intended change to the live counter: the window comes from the protocol profile instead of a literal 45 s.
live1 = live1.replace("export function newLiveSit() { return { phase", "export function newLiveSit(windowSec = 45) { return { windowSec, phase")
assert "windowSec = 45" in live1
live2 = live2.replace("if (f.t > S.t0 + 45000) { S.done = true; return S; }      // the count stops at 45 s for everyone",
                      "if (f.t > S.t0 + S.windowSec * 1000) { S.done = true; return S; }      // the count stops at the end of the window (45 s under KHOJ)")
assert "S.windowSec * 1000" in live2
# the final scoring block inside computeAttemptResultCore
i0 = next(i for i, l in enumerate(lines) if l == '      if (test.key === "sit_ups") {')
depth, j = 0, i0
while True:
    depth += lines[j].count("{") - lines[j].count("}")
    if depth == 0 and j > i0: break
    j += 1
inner = lines[i0 + 1:j]                                    # without the if line and its closing brace
inner = [l[6:] if l.startswith("      ") else l for l in inner]   # dedent to 2 spaces (inside the new function)
txt = "\n".join(inner)
txt = re.sub(r"(?m)^\s*const athleteAge = .*\n", "", txt)     # unused, and `athlete` is not in scope here
txt = re.sub(r"(?m)^\s*const windowSec = 45;.*\n", "", txt, count=1)      # now a parameter
txt = txt.replace("// Handbook rule: count stops at whistle (45 s for every athlete)", "// Handbook rule: the count stops at the end of the window (45 s under KHOJ, set by the protocol profile)")
score = ("/**\n * Final sit-up score from the usable frames (postureOk) of one recording.\n * windowSec: the counting window from the protocol profile (45 s under KHOJ).\n"
         " * Moved unchanged from computeAttemptResultCore apart from the window, which is now a parameter.\n */\nexport function scoreSitUps(ok, windowSec) {\n" + txt + "\n}")
(OUT / "measure/situps.js").write_text(
    HEAD + "import { median, pct, medianFilter } from \"../core/numeric.js\";\nimport { P, vis, dist2D, angleDeg, sideChain } from \"../core/geometry.js\";\n"
    "import { fail } from \"../core/result.js\";\nimport { t } from \"../core/i18n.js\";\n\nexport " + knee + "\n\n" + ev + "\n\n" + live1 + "\n" + live2 + "\n\n" + score + "\n")
print("wrote core/{numeric,geometry,result,i18n}.js and measure/situps.js")
