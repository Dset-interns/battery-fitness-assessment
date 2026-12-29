// @ts-nocheck: a simulator script, run by hand (node tools/validation/virtual/run.mjs)
// node report.mjs <folder with t*.json> <out.html>: the written findings and the full table of measured results in
// one page.
import fs from "node:fs";
import path from "node:path";
const [dir, out] = process.argv.slice(2),
  all = [
    "t1_height",
    "t2_weight",
    "t3_sitreach",
    "t4_vjump",
    "t5_bjump",
    "t6_ball",
    "t7_sprint",
    "t8_shuttle",
    "t9_situps",
    "t10_run800",
  ].map(f => JSON.parse(fs.readFileSync(path.join(dir, f + ".json"), "utf8")));
const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;"),
  F = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, "findings.json"), "utf8")),
  n = all.flat().reduce((s, r) => s + r.n, 0);
const unit = { sprint_30m: "s", shuttle_run: "s", endurance_run: "s", sit_ups: "reps", weight: "kg" },
  q = v => (v === null || v === undefined ? "" : v.toFixed(1)),
  want = { value: "a correct result", reject: "no result", notgreen: "not green if wrong" };
const table = rows =>
  `<div class="scroll"><table><thead><tr><th>Situation</th><th>Should give</th><th>Tries</th><th>Green</th><th>Amber</th><th>Refused</th><th>Average error</th><th>Worst error</th><th>Green but wrong</th></tr></thead><tbody>${rows.map(r => `<tr${r.greenWrong ? ' class="bad"' : ""}><td>${esc(r.name)}</td><td>${want[r.expect]}</td><td>${r.n}</td><td>${r.green}</td><td>${r.amber}</td><td>${r.reject}</td><td>${r.key === "weight" ? "" : q(r.mean)}</td><td>${r.key === "weight" ? "" : q(r.worst)}</td><td>${r.greenWrong || ""}</td></tr>`).join("")}</tbody></table></div>`;
const item = f =>
  `<article id="f${f.no}"><h3>${f.no}. ${esc(f.title)}</h3><p class="lvl">${esc(f.level)}</p><dl><dt>What goes wrong</dt><dd>${esc(f.what)}</dd><dt>Why it fails</dt><dd>${esc(f.why)}</dd><dt>Why it is bad</dt><dd>${esc(f.bad)}</dd><dt>What to change</dt><dd>${esc(f.change)}</dd><dt>Where</dt><dd class="code">${esc(f.where)}</dd></dl></article>`;
fs.writeFileSync(
  out,
  `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Virtual tests of the ten fitness tests</title><style>
body{font:16px/1.55 "Segoe UI",Arial,sans-serif;color:#1c2430;background:#fff;max-width:980px;margin:0 auto;padding:32px 20px}h1{font-size:28px;margin:0 0 4px}h2{font-size:21px;margin:44px 0 10px;border-bottom:2px solid #1c2430;padding-bottom:4px}h3{font-size:17px;margin:0 0 2px}
article{border-top:1px solid #cfd6df;padding:18px 0}.lvl{color:#a3261b;font-weight:600;margin:0 0 6px}dl{display:grid;grid-template-columns:140px 1fr;gap:6px 14px;margin:0}dt{font-weight:600}dd{margin:0}.code{font:13px/1.6 Consolas,monospace;color:#44505f;overflow-wrap:anywhere}
.scroll{overflow-x:auto}table{border-collapse:collapse;width:100%;font-size:13.5px}th,td{text-align:right;padding:5px 8px;border-bottom:1px solid #dde2e9;vertical-align:top}th:nth-child(-n+2),td:nth-child(-n+2){text-align:left}.bad td{background:#fbeceb}summary{cursor:pointer;font-weight:600;padding:8px 0}
@media(max-width:600px){dl{grid-template-columns:1fr}dd{margin-bottom:8px}}</style>
<h1>Virtual tests of the ten fitness tests</h1><p>27 December 2026. App version 945435b (branch job/height-flow). ${all.flat().length} situations, ${n.toLocaleString("en")} virtual attempts.</p>
<h2>Read this first</h2>${F.intro.map(p => `<p>${esc(p)}</p>`).join("")}
<h2>The ten tests in short</h2><div class="scroll"><table><thead><tr><th>Test</th><th>Verdict</th></tr></thead><tbody>${F.verdicts.map(v => `<tr><td><b>${esc(v[0])}</b></td><td>${esc(v[1])}</td></tr>`).join("")}</tbody></table></div>
<h2>What to change, most serious first</h2>${F.items.map((f, i) => item({ ...f, no: i + 1 })).join("")}
<h2>What works</h2><ul>${F.good.map(p => `<li>${esc(p)}</li>`).join("")}</ul>
<h2>What these tests cannot tell</h2><ul>${F.limits.map(p => `<li>${esc(p)}</li>`).join("")}</ul>
<h2>Every situation and its result</h2><p>Red rows: at least one try was green but wrong. "Wrong" means further from the truth than the project's own target (src/protocol/targets.js), or a result where there should be none. Plus is too much, minus is too little.</p>${all.map((rows, i) => `<details><summary>${i + 1}. ${F.verdicts[i][0]} (${rows.length} situations, errors in ${unit[rows[0].key] || "cm"})</summary>${table(rows)}</details>`).join("")}</html>`,
);
console.log(out, all.flat().length, n);
