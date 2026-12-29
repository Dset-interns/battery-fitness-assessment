#!/usr/bin/env node
// Re-score a sit-up angle trace with other thresholds (STEP2 brief J-E). Reads one trace CSV (written by a debug
// build of the app, see
// web/debug/situpTrace.js) and runs the app's own counter over its frames, so the numbers are the ones the app would
// have given.
//
//   node tools/validation/situp_replay.mjs trace.csv [--set NAME=value]... [--window SEC]
//
// NAME is a threshold constant of src/tests/sit-ups/counter.js (for example WRIST_EAR_MAX_RATIO). It prints one JSON
// object: the count, the fouls,
// the confidence, the reason codes and, for every rep, its fouls and the rules that could not be checked. Numbers and
// codes only.
//
// It reads a CSV of numbers and nothing else. It never opens a video or a photo: a file with a video or picture
// extension is refused before it is read.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { parseTraceCsv } from "../../web/debug/situpTrace.js";
import { newSitUpCount, stepSitUpCount } from "../../web/src/tests/sit-ups/counter.js";
import { sitUpResult } from "../../web/src/tests/sit-ups/countResult.js";

/** File types that are never read (a person's video or photo). */
const REFUSED = /\.(?:mp4|m4v|mov|avi|mkv|webm|3gp|jpe?g|png|webp|heic|gif|bmp)$/i;

/**
 * `NAME=value` pairs from the command line.
 * @param {string[]} pairs
 * @returns {Record<string, number>}
 */
export function parseSets(pairs) {
  /** @type {Record<string, number>} */
  const out = {};
  for (const p of pairs) {
    const m = /^([A-Z][A-Z0-9_]*)=(.*)$/.exec(p);
    if (!m) throw new Error(`--set needs NAME=value, got "${p}"`);
    const v = Number(m[2]);
    if (m[2].trim() === "" || !Number.isFinite(v)) throw new Error(`--set ${m[1]}: "${m[2]}" is not a number`);
    out[m[1]] = v;
  }
  return out;
}

/**
 * Score the trace again.
 * @param {string} text  the trace CSV
 * @param {Record<string, number>} thresholds  thresholds to replace, by constant name (an unknown name is an error)
 * @param {{windowSec?: number}} [o]  replace the counting window of the trace
 */
export function replay(text, thresholds, o = {}) {
  const { meta, frames } = parseTraceCsv(text);
  const windowSec = o.windowSec ?? meta.windowSec;
  let S = newSitUpCount({ windowSec, goMs: meta.goMs, thresholds });
  for (const f of frames) S = stepSitUpCount(S, f).state;
  const result = sitUpResult(S, { scale: { cmPerPx: meta.cmPerPx } });
  return {
    windowSec,
    goMs: meta.goMs,
    thresholds,
    frames: frames.length,
    counted: result.value ?? 0,
    fouled: result.fouls,
    incomplete: result.incomplete,
    confidence: result.confidence,
    valid: result.valid,
    reasons: result.reasons.map(r => r.code),
    reps: S.reps.map(r => ({
      n: r.n,
      valid: r.valid,
      fouls: r.fouls,
      incomplete: r.incomplete,
      unverified: r.unverified,
    })),
  };
}

/** @param {string[]} argv */
function main(argv) {
  const file = argv.find(
    a => !a.startsWith("--") && argv[argv.indexOf(a) - 1] !== "--set" && argv[argv.indexOf(a) - 1] !== "--window",
  );
  if (!file) throw new Error("usage: situp_replay.mjs trace.csv [--set NAME=value]... [--window SEC]");
  if (REFUSED.test(file) || path.extname(file).toLowerCase() !== ".csv")
    throw new Error(`${file}: this tool reads a trace CSV only; it never opens a video or a photo`);
  const sets = argv.flatMap((a, i) => (a === "--set" ? [argv[i + 1] ?? ""] : []));
  const w = argv.indexOf("--window");
  const windowSec = w >= 0 ? Number(argv[w + 1]) : undefined;
  if (windowSec !== undefined && !(windowSec > 0)) throw new Error("--window needs a number of seconds above 0");
  process.stdout.write(
    JSON.stringify(replay(fs.readFileSync(file, "utf8"), parseSets(sets), { windowSec }), null, 2) + "\n",
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    main(process.argv.slice(2));
  } catch (e) {
    process.stderr.write(`situp_replay: ${e instanceof Error ? e.message : String(e)}\n`);
    process.exit(1);
  }
}
