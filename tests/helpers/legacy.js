// Runs functions of the page code (web/src files without type checks) alone, in a closed box: the test gives them the
// state, the clock and everything else they would find on the page. Nothing of the page itself starts.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { parse } from "acorn";
import { appFiles, flat, once, read } from "./source.js";

/** @typedef {{text: string, file: string}} Piece */

/** Every top-level function of the page code, by name. @returns {Record<string, Piece>} */
export const appFunctions = once(() => {
  const out = /** @type {Record<string, Piece>} */ ({});
  for (const file of appFiles()) {
    const src = fs.readFileSync(file, "utf8");
    const tree = /** @type {any} */ (parse(src, { ecmaVersion: 2022, sourceType: "module" }));
    for (const node of tree.body) {
      const d = node.declaration || node;
      if (d.type === "FunctionDeclaration") out[d.id.name] = { text: src.slice(d.start, d.end), file };
    }
  }
  return out;
});

/** The text of one function of the page code. @param {string} name */
export function functionText(name) {
  const f = appFunctions()[name];
  if (!f) throw new Error(`no function ${name} in the page code`);
  return f.text;
}

// Plain constants the functions read. Listed by name, so nothing with a side effect is ever run.
const CONSTS = ["saveMemo", "saveWatch", "sessionStamp", "calibMoved", "UNIT"];

const constants = once(() => {
  const out = [];
  for (const file of appFiles()) {
    const src = fs.readFileSync(file, "utf8");
    const tree = /** @type {any} */ (parse(src, { ecmaVersion: 2022, sourceType: "module" }));
    for (const node of tree.body) {
      const d = node.declaration || node;
      if (d.type === "VariableDeclaration" && CONSTS.includes(d.declarations[0].id.name)) {
        out.push(src.slice(d.start, d.end));
      }
    }
  }
  return out;
});

/**
 * Every function of the page code as a callable, with `globals` in reach. The shared camera values (`rig.x`) are looked
 * up in the globals under their own name.
 * @param {Record<string, any>} [globals] `__replace` names the page functions the test brings itself
 * @returns {Record<string, (...args: any[]) => any>}
 */
export function loadLegacy(globals = {}) {
  const fns = appFunctions();
  const replaced = new Set(/** @type {string[]} */ (globals.__replace || []));
  const names = Object.keys(fns).filter(n => !replaced.has(n));
  const code = [...constants(), ...names.map(n => fns[n].text), `this.__api = { ${names.join(", ")} };`].join("\n");
  const ctx = vm.createContext({
    ...{ Math, Number, Array, Object, JSON, String, Date, isFinite, parseFloat, parseInt },
    ...globals,
  });
  ctx.rig = new Proxy(
    {},
    {
      get: (_, name) => ctx[String(name)],
      set: (_, name, value) => {
        ctx[String(name)] = value;
        return true;
      },
    },
  );
  vm.runInContext(code, ctx, { filename: "page code" });
  return ctx.__api;
}

/** The English-only translation function the page calls as t(en, hi). @param {string} en */
export const tEn = en => en;

/** What the page code imports from the checked modules, as one object for the closed box. */
export async function moduleGlobals() {
  const mods = await Promise.all([
    import("../../web/src/shared/numeric.js"),
    import("../../web/src/shared/geometry.js"),
    import("../../web/src/shared/result.js"),
    import("../../web/src/shared/i18n.js"),
    import("../../web/src/shared/format.js"),
    import("../../web/src/vision/calibration.js"),
    import("../../web/src/vision/heightVertex.js"),
    import("../../web/src/vision/bodyScale.js"),
    import("../../web/src/vision/groundPlane.js"),
    import("../../web/src/scoring/bands.js"),
    import("../../web/src/scoring/reasons.js"),
    import("../../web/src/ui/parts/meterView.js"),
    import("../../web/src/tests/shared/frozenPicture.js"),
    import("../../web/src/protocol/active.js"),
    import("../../web/src/protocol/profiles.js"),
    import("../../web/src/protocol/retake.js"),
    import("../../web/src/protocol/rejections.js"),
    import("../../web/src/scoring/attempts.js"),
    import("../../web/src/storage/stateSave.js"),
    import("../../web/src/storage/attemptStore.js"),
    import("../../web/src/sync/attemptRows.js"),
    import("../../web/src/report/legs.js"),
    import("../../web/src/tests/shared/measuredHeight.js"),
    import("../../web/src/protocol/sitReach.js"),
    import("../../web/src/protocol/jumpRules.js"),
    import("../../web/src/tests/shared/motionTiming.js"),
    import("../../web/src/tests/shared/runFinish.js"),
    import("../../web/src/tests/height/measure.js"),
    import("../../web/src/tests/height/result.js"),
    import("../../web/src/tests/sit-reach/measure.js"),
    import("../../web/src/tests/sit-reach/score.js"),
    import("../../web/src/tests/sit-reach/fingertip.js"),
    import("../../web/src/tests/sit-ups/measure.js"),
    import("../../web/src/tests/sit-ups/counter.js"),
    import("../../web/src/tests/broad-jump/measure.js"),
    import("../../web/src/tests/ball-throw/measure.js"),
    import("../../web/src/tests/vertical-jump/measure.js"),
    import("../../web/src/tests/vertical-jump/frame.js"),
    import("../../web/src/tests/vertical-jump/result.js"),
    import("../../web/src/tests/shuttle/measure.js"),
    import("../../web/src/tests/sprint-30m/measure.js"),
    import("../../web/src/tests/run-800m/measure.js"),
    import("../../web/src/tests/broad-jump/takeOffLine.js"),
    import("../../web/src/tests/sit-reach/checks.js"),
    import("../../web/src/tests/sit-reach/pictureResult.js"),
    import("../../web/src/tests/sit-ups/limits.js"),
    import("../../web/src/tests/sit-ups/countResult.js"),
    import("../../web/src/tests/vertical-jump/standingReach.js"),
    import("../../web/src/scoring/recount.js"),
  ]);
  const all = Object.assign({}, ...mods);
  return { ...all, rsn: all.reason, bodyCrownOffsetPx: all.crownOffsetPx }; // the page uses these names
}

const clean = (/** @type {string} */ s) =>
  flat(s)
    .replace(/\b(cap|rig)\./g, "")
    .replace(/\(cap(?:, |(?=\)))/g, "(");

/** One function of the page code, flat, without `cap.` and `rig.`. @param {string} name */
export const codeOf = name => clean(functionText(name));

/** What one button does: the entry with this name in the files of web/src/app/actions, flat. @param {string} name */
export function actionOf(name) {
  for (const file of fs.readdirSync(path.resolve(import.meta.dirname, "../../web/src/app/actions"))) {
    const src = read(`web/src/app/actions/${file}`);
    const tree = /** @type {any} */ (parse(src, { ecmaVersion: 2022, sourceType: "module" }));
    for (const node of tree.body) {
      const d = (node.declaration || node).declarations?.[0];
      if (`${d?.id.name}.js` !== file) continue;
      const p = d.init.properties.find((/** @type {any} */ x) => (x.key.name || x.key.value) === name);
      if (p) return clean(src.slice(p.start, p.end));
    }
  }
  throw new Error(`no action ${name}`);
}

/** The statements directly inside one function of the page code, flat. @param {string} name */
export function statementsOf(name) {
  const text = functionText(name);
  const f = /** @type {any} */ (parse(text, { ecmaVersion: 2022, sourceType: "module" })).body[0];
  return f.body.body.map((/** @type {any} */ s) => clean(text.slice(s.start, s.end)));
}
