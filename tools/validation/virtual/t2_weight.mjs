// @ts-nocheck: a simulator script, run by hand (node tools/validation/virtual/run.mjs)
// Weight is typed in, so the test is the typing: the page's own saveManual with everything around it replaced by
// stand-ins.
import { rows } from "./world.mjs";
import { weightKg } from "../../../web/src/tests/weight/entry.js";
// [what is typed, what must be stored (null: must be refused), words]
const CASES = [
  ["62", 62, "whole number"],
  ["62.4", 62, "rounds down"],
  ["62.5", 63, "half rounds up"],
  ["62,6", 63, "comma"],
  [" 62 ", 62, "spaces"],
  ["0", null, "zero"],
  ["", null, "empty"],
  ["abc", null, "letters"],
  ["-55", null, "minus"],
  ["0.4", null, "under half a kilogram"],
  ["5", null, "5 kg, a slip for 50"],
  ["620", null, "620 kg, a missing point"],
  ["6200", null, "6200 kg"],
  ["62kg", 62, "with the unit"],
  ["6 2", null, "space inside: 6 2"],
  ["62.4.1", null, "two points"],
  ["1e3", null, "1e3"],
  ["६२", 62, "Hindi digits"],
  ["137", null, "137, pounds typed as kilograms"],
];
for (const [text, want, name] of CASES) {
  const v = weightKg(text),
    saved = v > 0 ? v : null,
    ok = saved === want;
  rows.push({
    key: "weight",
    group: "Typing",
    name: `"${text}" ${name}`,
    expect: want === null ? "reject" : "value",
    n: 1,
    note: "",
    tol: 0,
    green: saved !== null ? 1 : 0,
    amber: 0,
    reject: saved === null ? 1 : 0,
    greenWrong: saved !== null && !ok ? 1 : 0,
    wrong: ok ? 0 : 1,
    mean: saved,
    worst: saved,
    p95: null,
    codes: [],
  });
}
