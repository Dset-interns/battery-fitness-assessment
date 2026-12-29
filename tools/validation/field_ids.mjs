#!/usr/bin/env node
// Field day, run on the laptop: gives the printed participant IDs (P001...) to the app's participant codes in the
// results and reference files,
// and cross-checks the files against the daily participant log. The app's code is "P" plus the last six digits of the
// registration time and is
// shown on the athlete rows of the phone (set-up and session screens, consent screen); the log records, per
// participant, the code on each phone.
//
//   node tools/validation/field_ids.mjs --map participant_map.csv --results results.csv [--reference reference.csv]
// [--out folder]
//
// participant_map.csv: header `participant_id,codes,age,sex`; codes: the app's code on each phone, separated by ";"
// (P001,P482913;P120044,17,F);
// age and sex are optional and are only used to cross-check. Nothing is guessed from the order. It stops (exit 1) on:
// a code in the files that is
// not in the map, a code given to two participants or twice, an ID that is not unique, an age or sex in the files
// that differs from the log.
// A mapped code with no rows is only a warning (registered and not tested, or the other way round: look at the log).
// The app's files are not
// changed; <name>_ids.csv is written. It reads CSV text only and never touches a video.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseCsv, toCsv } from "../../web/src/report/csv.js";

/** @typedef {{id: string, codes: string[], age: string, sex: string}} MapEntry */

/**
 * @param {string} text CSV text of the map @returns {{entries: MapEntry[], problems: string[]}}
 */
export function parseMap(text) {
  /** @type {MapEntry[]} */ const entries = [];
  /** @type {string[]} */ const problems = [];
  for (const [i, r] of parseCsv(text).entries()) {
    const id = (r.participant_id || "").trim(),
      codes = (r.codes || "")
        .split(";")
        .map(c => c.trim())
        .filter(Boolean);
    if (!id) {
      problems.push(`map row ${i + 1}: no participant_id`);
      continue;
    }
    if (!codes.length) problems.push(`${id}: no code in the map`);
    for (const c of codes) if (!/^P\d{6}$/.test(c)) problems.push(`${id}: "${c}" is not P and six digits`);
    entries.push({ id, codes, age: (r.age || "").trim(), sex: (r.sex || "").trim() });
  }
  const ids = new Set();
  for (const e of entries) {
    if (ids.has(e.id)) problems.push(`${e.id}: appears twice in the map`);
    ids.add(e.id);
  }
  /** @type {Map<string, string>} */ const owner = new Map();
  for (const e of entries)
    for (const c of e.codes) {
      const o = owner.get(c);
      if (o !== undefined) problems.push(`${c}: given to ${o} and ${e.id}`);
      else owner.set(c, e.id);
    }
  return { entries, problems };
}

/**
 * Cross-check the rows of the app's files against the map. Errors stop the run; warnings do not.
 * @param {MapEntry[]} entries @param {Array<Record<string, string>>} rows rows of the results file (and the reference
 * file, which has no age or sex)
 * @returns {{errors: string[], warnings: string[], codeToId: Record<string, string>}}
 */
export function crossCheck(entries, rows) {
  /** @type {Record<string, string>} */ const codeToId = Object.create(null);
  const byId = new Map(entries.map(e => [e.id, e]));
  for (const e of entries) for (const c of e.codes) codeToId[c] = e.id;
  const errors = [],
    warnings = [],
    seen = new Set(),
    reported = new Set();
  for (const r of rows) {
    const c = r.participant_code;
    if (!c) continue;
    seen.add(c);
    const id = codeToId[c];
    if (id === undefined) {
      if (!reported.has("u" + c)) {
        errors.push(`${c} is in the files but not in the map (an athlete not written in the log?)`);
        reported.add("u" + c);
      }
      continue;
    }
    const e = /** @type {MapEntry} */ (byId.get(id));
    if (e.age && r.age_years && String(Number(e.age)) !== String(Number(r.age_years)) && !reported.has("a" + c)) {
      errors.push(`${id} (${c}): age ${r.age_years} in the files but ${e.age} in the log`);
      reported.add("a" + c);
    }
    if (e.sex && r.gender && e.sex[0].toUpperCase() !== r.gender[0].toUpperCase() && !reported.has("s" + c)) {
      errors.push(`${id} (${c}): sex ${r.gender} in the files but ${e.sex} in the log`);
      reported.add("s" + c);
    }
  }
  for (const e of entries)
    for (const c of e.codes)
      if (!seen.has(c))
        warnings.push(
          `${e.id} (${c}): in the log but no rows in the files (registered and not tested, or the other phone)`,
        );
  return { errors, warnings, codeToId };
}

/**
 * Replace the participant_code column; every other cell is carried over through the CSV parser, so quoted cells and
 * line breaks inside them survive.
 * @param {string} text CSV text with a participant_code column @param {Record<string, string>} codeToId @returns
 * {string}
 */
export function relabel(text, codeToId) {
  const head = parseCsv(text.replace(/^﻿/, "").split(/\r?\n/)[0] + "\n0")[0]; // the header line only, to keep the column order
  const columns = Object.keys(head);
  if (!columns.includes("participant_code")) throw new Error("no participant_code column");
  const rows = parseCsv(text).map(r => {
    if (r.participant_code === "") return r; // a blank cell stays blank
    if (!Object.hasOwn(codeToId, r.participant_code)) throw new Error(`no ID for the code ${r.participant_code}`);
    return { ...r, participant_code: codeToId[r.participant_code] };
  });
  return toCsv(columns, rows);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const a = process.argv.slice(2),
    opt = (/** @type {string} */ n) => {
      const i = a.indexOf(n);
      return i >= 0 ? a[i + 1] : null;
    };
  const mp = opt("--map"),
    rp = opt("--results"),
    fp = opt("--reference"),
    out = opt("--out");
  if (!mp || !rp) {
    process.stderr.write(
      "usage: field_ids.mjs --map participant_map.csv --results results.csv [--reference reference.csv] [--out folder]\n",
    );
    process.exit(2);
  }
  const { entries, problems } = parseMap(fs.readFileSync(mp, "utf8"));
  const texts = [rp, ...(fp ? [fp] : [])].map(p => [p, fs.readFileSync(p, "utf8")]);
  const rows = texts.flatMap(([, t]) => parseCsv(t));
  const cc = crossCheck(entries, rows),
    errors = [...problems, ...cc.errors];
  for (const w of cc.warnings) process.stdout.write(`warning: ${w}\n`);
  if (errors.length) {
    for (const e of errors) process.stderr.write(`ERROR: ${e}\n`);
    process.stderr.write("Nothing was written. Fix the log or the map; do not guess.\n");
    process.exit(1);
  }
  for (const [p, t] of texts) {
    const dest = path.join(out || path.dirname(p), path.basename(p).replace(/\.csv$/, "") + "_ids.csv");
    fs.writeFileSync(dest, relabel(t, cc.codeToId));
    process.stdout.write(`wrote ${dest}\n`);
  }
}
