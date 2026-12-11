#!/usr/bin/env node
// Calibration day, run on the laptop: a table of how often each reason code appears per test, split by what the attempt was meant to be, to set thresholds.
//
//   node tools/validation/rejections_table.mjs results1.csv [results2.csv ...] [--reference ref1.csv ...] [--json]
//
// The results files are the app's "Results (CSV)". The optional reference files are the filled-in reference sheets of the same phones: the notes column
// says what each attempt was meant to be, with the token `fault=none` (a correct attempt) or `fault=<kind>` (a deliberate fault: bounce, knees, toes,
// shuffle, ...). An attempt with no such token is "unlabelled". A rejection on a `fault=none` attempt is a false rejection: that is the number to
// look at when a threshold is set. Counts only; no accuracy figure is made from them. It reads CSV text only and never touches a video.
import fs from "node:fs";
import { parseCsv } from "../../ios/iphone-pwa/src/export/pilotCsv.js";

/** @typedef {{test: string, code: string, attempts: number, rejected: number, clean: number, cleanRejected: number, fault: number, faultRejected: number, unlabelled: number}} Row */
/** @typedef {{test: string, attempts: number, valid: number, rejected: number, technical: number, green: number, amber: number, cleanAttempts: number, cleanRejected: number}} Summary */

/**
 * What an attempt was meant to be, from the notes of the reference row.
 * @param {string|undefined} notes @returns {"clean"|"fault"|"unlabelled"}
 */
export function intent(notes) {
  const m = /fault=([A-Za-z0-9_-]+)/i.exec(notes || "");
  if (!m) return "unlabelled";
  return m[1].toLowerCase() === "none" ? "clean" : "fault";
}

/**
 * @param {Array<Record<string, string>>} results rows of the results files
 * @param {Array<Record<string, string>>} reference rows of the reference files (may be empty)
 * @returns {{rows: Row[], summary: Summary[], unmatched: number}}
 */
export function buildTable(results, reference) {
  const notesOf = new Map(reference.map(r => [`${r.participant_code}|${r.test_key}|${r.attempt_no}`, r.notes]));
  /** @type {Map<string, Row>} */ const rows = new Map();
  /** @type {Map<string, Summary>} */ const sum = new Map();
  let unmatched = 0;
  for (const a of results) {
    if (!a.test_key) continue;
    const k = `${a.participant_code}|${a.test_key}|${a.attempt_no}`;
    if (reference.length && !notesOf.has(k)) unmatched++;
    const it = intent(notesOf.get(k)), rejected = a.valid !== "yes";
    const s = sum.get(a.test_key) || { test: a.test_key, attempts: 0, valid: 0, rejected: 0, technical: 0, green: 0, amber: 0, cleanAttempts: 0, cleanRejected: 0 };
    s.attempts++; if (rejected) s.rejected++; else s.valid++;
    if (a.attempt_status === "technical") s.technical++;
    if (!rejected && a.confidence === "GREEN") s.green++;
    if (!rejected && a.confidence === "AMBER") s.amber++;
    if (it === "clean") { s.cleanAttempts++; if (rejected) s.cleanRejected++; }
    sum.set(a.test_key, s);
    const codes = (a.reason_codes || "").split(";").map(c => c.trim()).filter(Boolean);
    for (const code of codes.length ? codes : ["(no reason)"]) {
      const rk = `${a.test_key}|${code}`;
      const r = rows.get(rk) || { test: a.test_key, code, attempts: 0, rejected: 0, clean: 0, cleanRejected: 0, fault: 0, faultRejected: 0, unlabelled: 0 };
      r.attempts++; if (rejected) r.rejected++;
      if (it === "clean") { r.clean++; if (rejected) r.cleanRejected++; } else if (it === "fault") { r.fault++; if (rejected) r.faultRejected++; } else r.unlabelled++;
      rows.set(rk, r);
    }
  }
  const byTest = (/** @type {{test: string}} */ a, /** @type {{test: string}} */ b) => a.test.localeCompare(b.test);
  return { rows: [...rows.values()].sort((a, b) => byTest(a, b) || b.attempts - a.attempts || a.code.localeCompare(b.code)), summary: [...sum.values()].sort(byTest), unmatched };
}

/**
 * @param {{rows: Row[], summary: Summary[], unmatched: number}} t @returns {string} markdown
 */
export function toMarkdown(t) {
  const out = ["## Per test", "", "| test | attempts | valid | rejected | technical | green | amber | clean attempts | clean rejected (false rejections) |", "|---|---|---|---|---|---|---|---|---|"];
  for (const s of t.summary) out.push(`| ${s.test} | ${s.attempts} | ${s.valid} | ${s.rejected} | ${s.technical} | ${s.green} | ${s.amber} | ${s.cleanAttempts} | ${s.cleanRejected} |`);
  out.push("", "## Per reason code", "", "| test | reason code | attempts with it | rejected | on clean attempts | of which rejected | on deliberate faults | of which rejected | unlabelled |", "|---|---|---|---|---|---|---|---|---|");
  for (const r of t.rows) out.push(`| ${r.test} | ${r.code} | ${r.attempts} | ${r.rejected} | ${r.clean} | ${r.cleanRejected} | ${r.fault} | ${r.faultRejected} | ${r.unlabelled} |`);
  if (t.unmatched) out.push("", `${t.unmatched} result rows had no reference row (their intent is unlabelled).`);
  return out.join("\n") + "\n";
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split("/").pop() || "?")) {
  const a = process.argv.slice(2), refs = [], files = []; let json = false;
  for (let i = 0; i < a.length; i++) { if (a[i] === "--json") json = true; else if (a[i] === "--reference") { while (a[i + 1] && !a[i + 1].startsWith("--")) refs.push(a[++i]); } else files.push(a[i]); }
  if (!files.length) { process.stderr.write("usage: rejections_table.mjs results.csv [...] [--reference reference.csv ...] [--json]\n"); process.exit(2); }
  const read = (/** @type {string[]} */ ps) => ps.flatMap(p => parseCsv(fs.readFileSync(p, "utf8")));
  const t = buildTable(read(files), read(refs));
  process.stdout.write(json ? JSON.stringify(t, null, 1) + "\n" : toMarkdown(t));
}
