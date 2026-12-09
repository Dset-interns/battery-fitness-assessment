#!/usr/bin/env node
// Field day, run on the laptop: gives the printed participant IDs (P001...) to the app's participant codes in the results and reference files.
//
//   node tools/validation/field_ids.mjs --results results.csv --reference reference.csv --ids P001,P002,P003 [--out folder]
//
// The app's code is "P" plus the last six digits of the athlete's registration time (it is not shown on the phone), so on one phone the codes in
// ascending order are the registration order. --ids is the IDs of that phone's athletes in the order they were registered on it (the daily
// participant log, one phone at a time). The two files are rewritten as <name>_ids.csv; the app's files are not changed. A different number of
// codes and IDs stops the script. It reads CSV text only and never touches a video.
import fs from "node:fs";
import path from "node:path";
import { parseCsv } from "../../ios/iphone-pwa/src/export/pilotCsv.js";

/**
 * @param {string[]} codes the participant codes found in the files (repeats allowed)
 * @param {string[]} ids the printed IDs, in registration order on this phone
 * @returns {{ok: true, map: Record<string, string>}|{ok: false, message: string}}
 */
export function mapCodes(codes, ids) {
  const bad = codes.find(c => !/^P\d{6}$/.test(c));
  if (bad !== undefined && bad !== "") return { ok: false, message: `the code "${bad}" is not P and six digits` };
  const uniq = [...new Set(codes)].sort();
  if (new Set(ids).size !== ids.length) return { ok: false, message: "the ID list has a repeated ID" };
  if (uniq.length !== ids.length) return { ok: false, message: `${uniq.length} participant codes in the files but ${ids.length} IDs given: an athlete was registered and not tested, or the other way round. Fix the list, do not guess.` };
  return { ok: true, map: Object.fromEntries(uniq.map((c, i) => [c, ids[i]])) };
}

/**
 * Replace the participant_code column. The text is changed only in that column; every other cell is kept as written.
 * @param {string} text CSV text with a header that has participant_code @param {Record<string, string>} map @returns {string}
 */
export function relabel(text, map) {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/);
  const head = lines[0].split(","), col = head.indexOf("participant_code");
  if (col < 0) throw new Error("no participant_code column");
  return lines.map((l, i) => {
    if (i === 0 || l === "") return l;
    const cells = l.split(",");       // participant_code is the first column of both files and holds no comma or quote
    const code = cells[col];
    if (!(code in map)) throw new Error(`no ID for the code ${code}`);
    cells[col] = map[code];
    return cells.join(",");
  }).join("\n");
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const a = process.argv.slice(2), opt = (/** @type {string} */ n) => { const i = a.indexOf(n); return i >= 0 ? a[i + 1] : null; };
  const rp = opt("--results"), fp = opt("--reference"), ids = (opt("--ids") || "").split(",").map(s => s.trim()).filter(Boolean), out = opt("--out");
  if (!rp || !fp || !ids.length) { process.stderr.write("usage: field_ids.mjs --results r.csv --reference ref.csv --ids P001,P002,... [--out folder]\n"); process.exit(2); }
  const rt = fs.readFileSync(rp, "utf8"), ft = fs.readFileSync(fp, "utf8");
  const codes = [...parseCsv(rt), ...parseCsv(ft)].map(r => r.participant_code).filter(Boolean);
  const m = mapCodes(codes, ids);
  if (!m.ok) { process.stderr.write(m.message + "\n"); process.exit(1); }
  for (const [p, t] of [[rp, rt], [fp, ft]]) {
    const dest = path.join(out || path.dirname(p), path.basename(p).replace(/\.csv$/, "") + "_ids.csv");
    fs.writeFileSync(dest, relabel(t, m.map)); process.stdout.write(`wrote ${dest}\n`);
  }
  for (const [c, id] of Object.entries(m.map)) process.stdout.write(`${c} -> ${id}\n`);
}
