// Loads functions straight out of the CURRENT ios/iphone-pwa/index.html, so the characterisation tests can pin down what the
// shipped code does before it is split into modules (task A1). After the split these tests import the modules instead and the
// expected values stay the same: that is the proof that the refactor changed nothing.
//
// Only top-level `function` declarations (4-space indent) and a short list of plain constants are taken. Nothing in the page runs;
// the functions are compiled in an isolated vm context with the globals the test supplies (t, state, performance, ...).
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const FILE = path.resolve(import.meta.dirname, "../../ios/iphone-pwa/index.html");

export function pageScript() {
  const html = fs.readFileSync(FILE, "utf8");
  const m = html.match(/<script type="module">([\s\S]*?)<\/script>/);
  if (!m) throw new Error("module script not found in index.html");
  return m[1];
}

/** @param {string} src */
export function topLevelFunctions(src) {
  const lines = src.split("\n"), out = /** @type {Record<string, string>} */ ({});
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^    (?:async )?function (\w+)\(/);
    if (!m) continue;
    let depth = 0, started = false, j = i;
    for (; j < lines.length; j++) {
      for (const ch of lines[j]) { if (ch === "{") { depth++; started = true; } else if (ch === "}") depth--; }
      if (started && depth === 0) break;
    }
    out[m[1]] = lines.slice(i, j + 1).join("\n");
  }
  return out;
}

// Plain single-line constants the pure functions read. Listed by name so nothing with a side effect is ever evaluated.
const CONSTS = ["saveMemo", "saveWatch", "sessionStamp", "calibMoved", "handNote", "A4_MARKER_DEFAULT", "A4_PAPER", "UNIT"];
/** @param {string} src */
function constLines(src) {
  const out = [];
  for (const name of CONSTS) {
    const m = src.match(new RegExp("^    const " + name + " = .*;[^\\n]*$", "m"));
    if (m) out.push(m[0]);
  }
  return out;
}

/**
 * Returns every top-level function of the page as a callable, compiled with `globals` in scope.
 * The page is not type-checked and its functions are found by name at run time, so the API is a loose map of callables.
 * @param {Record<string, unknown>} [globals]
 * @returns {Record<string, (...args: any[]) => any>}
 */
export function loadLegacy(globals = {}) {
  const src = pageScript(), fns = topLevelFunctions(src);
  // A test may replace page functions with its own (it passes them as globals and names them in `__replace`): the ones named are not compiled.
  const replaced = new Set(/** @type {string[]} */ (globals.__replace || []));
  const names = Object.keys(fns).filter(n => !replaced.has(n));
  const code = [...constLines(src), ...names.map(n => fns[n]), `this.__api = { ${names.join(", ")} };`].join("\n");
  const ctx = vm.createContext({ Math, Number, Array, Object, JSON, String, Date, isFinite, parseFloat, parseInt, ...globals });
  vm.runInContext(code, ctx, { filename: "index.html(legacy)" });
  return ctx.__api;
}

/**
 * The English-only translation function the page calls as t(en, hi).
 * @param {string} en
 */
export const tEn = (en) => en;

/**
 * Everything the page imports from ios/iphone-pwa/src, as one object, for the sandbox. After task A1 the page no longer defines
 * these functions itself, it imports them; the functions that stay in the page (computeAttemptResult, fmtV, ...) call them.
 */
export async function moduleGlobals() {
  const mods = await Promise.all([
    import("../../ios/iphone-pwa/src/core/numeric.js"), import("../../ios/iphone-pwa/src/core/geometry.js"),
    import("../../ios/iphone-pwa/src/core/result.js"), import("../../ios/iphone-pwa/src/core/i18n.js"), import("../../ios/iphone-pwa/src/core/format.js"), import("../../ios/iphone-pwa/src/measure/calibration.js"), import("../../ios/iphone-pwa/src/measure/verticalJump.js"),
    import("../../ios/iphone-pwa/src/measure/situps.js"), import("../../ios/iphone-pwa/src/measure/motionTiming.js"), import("../../ios/iphone-pwa/src/core/frozenPicture.js"), import("../../ios/iphone-pwa/src/measure/sprintFinish.js"), import("../../ios/iphone-pwa/src/protocol/active.js"), import("../../ios/iphone-pwa/src/core/reasons.js"), import("../../ios/iphone-pwa/src/export/legs.js"), import("../../ios/iphone-pwa/src/measure/bands.js"), import("../../ios/iphone-pwa/src/storage/stateSave.js"), import("../../ios/iphone-pwa/src/storage/attemptStore.js"), import("../../ios/iphone-pwa/src/measure/heightVertex.js"), import("../../ios/iphone-pwa/src/protocol/profiles.js"), import("../../ios/iphone-pwa/src/measure/attempts.js"), import("../../ios/iphone-pwa/src/protocol/retake.js"), import("../../ios/iphone-pwa/src/protocol/rejections.js"), import("../../ios/iphone-pwa/src/sync/attemptRows.js"), import("../../ios/iphone-pwa/src/measure/measuredHeight.js"),
    import("../../ios/iphone-pwa/src/protocol/sitReach.js"), import("../../ios/iphone-pwa/src/measure/sitReach.js"),
    import("../../ios/iphone-pwa/src/measure/broadJump.js"), import("../../ios/iphone-pwa/src/protocol/jumpRules.js"),
    import("../../ios/iphone-pwa/src/measure/bodyScale.js"), import("../../ios/iphone-pwa/src/core/groundPlane.js"),
    import("../../ios/iphone-pwa/src/tests/height/heightFrame.js"), import("../../ios/iphone-pwa/src/tests/height/heightResult.js"),
    import("../../ios/iphone-pwa/src/ui/meterView.js"), import("../../ios/iphone-pwa/src/measure/fingertip.js"), import("../../ios/iphone-pwa/src/measure/ballFlight.js"), import("../../ios/iphone-pwa/src/measure/bands.js"),
    import("../../ios/iphone-pwa/src/tests/vjump/jumpFrame.js"), import("../../ios/iphone-pwa/src/tests/vjump/jumpResult.js"),
  ]);
  // The page imports `reason` as `rsn`, so the sandbox has it under that name too.
  const all = Object.assign({}, ...mods);
  return { ...all, rsn: all.reason, bodyCrownOffsetPx: all.crownOffsetPx };      // the page imports crownOffsetPx under this name
}
