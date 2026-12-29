#!/usr/bin/env node
// Pilot analysis, run by the team on a laptop: joins the app's results file with the filled-in reference file and
// prints, per test, how
// well they agree. Prints numbers only. It reads two CSV files and nothing else; it never touches a video.
//
//   node tools/validation/agreement.mjs results.csv reference.csv [--json]
//
// Per test with an absolute target: n, bias (mean of app minus reference), standard deviation of the differences,
// limits of agreement
// (bias +- 1.96 sd), the largest absolute error, and the share within the target tolerance (Concept Note section 2,
// second-hand; see
// src/protocol/targets.js). By confidence band: the same share, so "is green really within tolerance" can be
// answered. Sit-ups: the
// share of attempts whose count equals the reference count, against the 95 percent target.
import fs from "node:fs";
import { pathToFileURL } from "node:url";
import { parseCsv } from "../../web/src/report/csv.js";
import { ACCURACY_TARGETS } from "./targets.js";

/** Multiplier of the standard deviation for the 95 percent limits of agreement (Bland and Altman). */
const LOA_Z = 1.96;

/**
 * One attempt of the app joined to its reference row.
 * @typedef {object} Pair
 * @property {string} key
 * @property {string} test
 * @property {boolean} valid
 * @property {string} confidence  GREEN, AMBER or RED
 * @property {number|null} app  the app's value
 * @property {number|null} ref  the reference value
 * @property {number|null} refB  the second assessor's value, when there is one
 * @property {string} reason  the app's reasons as short English labels (reason_labels; an earlier file has
 * reject_reason)
 * @property {number|null} age
 * @property {string} gender
 * @property {string} device
 * @property {string} lighting
 */
/**
 * A pair with both values present (valid, app and ref not null). @typedef {Pair & {app: number, ref: number}}
 * ComparablePair
 */
/** @typedef {{kind: "abs", tolerance: number, unit: string} | {kind: "count", minAgreement: number}} AccuracyTarget */
/** @typedef {{n: number, shareWithinTolerance: number|null}} ConfidenceBand */
/**
 * The per-test summary. The fields after rejectReasons depend on the kind of target.
 * @typedef {object} AgreementEntry
 * @property {number} attempts
 * @property {number} compared
 * @property {number} rejected
 * @property {Record<string, number>} rejectReasons
 * @property {number} [disagreeingAssessors]
 * @property {number|null} [exactAgreement]
 * @property {number} [target]
 * @property {boolean|null} [meetsTarget]
 * @property {number|null} [largestError]
 * @property {string} [unit]
 * @property {number} [tolerance]
 * @property {number|null} [bias]
 * @property {number|null} [sd]
 * @property {number|null} [loaLow]
 * @property {number|null} [loaHigh]
 * @property {number|null} [largestAbsError]
 * @property {number|null} [shareWithinTolerance]
 * @property {Record<string, ConfidenceBand>} [byConfidence]
 * @property {string} [note]
 */

// ACCURACY_TARGETS is frozen with literal members; this is the same object viewed as a lookup by any test name (an
// unknown test gives undefined).
const TARGETS = /** @type {Record<string, AccuracyTarget | undefined>} */ (ACCURACY_TARGETS);

/** @param {string|null|undefined} s @returns {number|null} */
const num = s => (s === "" || s === undefined || s === null ? null : Number.isFinite(+s) ? +s : null);
/** @param {number[]} a */
const mean = a => a.reduce((s, v) => s + v, 0) / a.length;
/** @param {number[]} a @returns {number|null} */
const sd = a => (a.length < 2 ? null : Math.sqrt(a.reduce((s, v) => s + (v - mean(a)) ** 2, 0) / (a.length - 1)));
/** @param {number|null} v @param {number} [d] @returns {number|null} */
const round = (v, d = 3) => (v === null ? null : Math.round(v * 10 ** d) / 10 ** d);

/**
 * Join the two files on participant, test and attempt, and keep the pairs that can be compared.
 * @param {Array<Record<string,string>>} app
 * @param {Array<Record<string,string>>} ref
 * @returns {{pairs: Pair[], problems: string[]}}
 */
export function join(app, ref) {
  /** @type {string[]} */
  const problems = [];
  /** @type {Map<string, Record<string,string>>} */
  const byKey = new Map();
  for (const r of ref) {
    const k = `${r.participant_code}|${r.test_key}|${r.attempt_no}`;
    if (byKey.has(k)) problems.push(`duplicate reference row ${k}`);
    byKey.set(k, r);
  }
  /** @type {Pair[]} */
  const pairs = [];
  const seen = new Set();
  for (const a of app) {
    const k = `${a.participant_code}|${a.test_key}|${a.attempt_no}`;
    seen.add(k);
    const r = byKey.get(k);
    if (!r) {
      problems.push(`no reference row for ${k}`);
      continue;
    }
    if (r.unit && a.unit && r.unit !== a.unit) {
      problems.push(`unit differs for ${k}: app ${a.unit}, reference ${r.unit}`);
      continue;
    }
    pairs.push({
      key: k,
      test: a.test_key,
      valid: a.valid === "yes",
      confidence: a.confidence,
      app: num(a.app_value),
      ref: num(r.reference_value),
      refB: num(r.reference_value_b),
      reason: a.reason_labels ?? a.reject_reason ?? "",
      age: num(a.age_years),
      gender: a.gender,
      device: r.device_model,
      lighting: r.lighting,
    });
  }
  for (const k of byKey.keys()) if (!seen.has(k)) problems.push(`reference row without an app attempt: ${k}`);
  return { pairs, problems };
}

/** @param {Pair} p @returns {p is ComparablePair} */
const isComparable = p => p.valid && p.app !== null && p.ref !== null;

/** @param {Pair[]} pairs @returns {Record<string, AgreementEntry>} per-test summary */
export function agreement(pairs) {
  /** @type {Record<string, AgreementEntry>} */
  const out = {};
  const tests = [...new Set(pairs.map(p => p.test))];
  for (const test of tests) {
    const all = pairs.filter(p => p.test === test),
      target = TARGETS[test];
    const comparable = all.filter(isComparable);
    const rejected = all.filter(p => !p.valid);
    /** @type {AgreementEntry} */
    const entry = {
      attempts: all.length,
      compared: comparable.length,
      rejected: rejected.length,
      rejectReasons: countBy(rejected.map(p => p.reason || "(none)")),
    };
    if (target && target.kind === "count") {
      // two assessors: the reference is their count when they agree; where they differ, the pair is reported and left
      // out
      const usable = comparable.filter(p => p.refB === null || p.refB === p.ref);
      entry.disagreeingAssessors = comparable.length - usable.length;
      const exact = usable.filter(p => p.app === p.ref).length;
      entry.compared = usable.length;
      entry.exactAgreement = usable.length ? round(exact / usable.length) : null;
      entry.target = target.minAgreement;
      entry.meetsTarget = usable.length ? exact / usable.length >= target.minAgreement : null;
      entry.largestError = usable.length ? Math.max(...usable.map(p => Math.abs(p.app - p.ref))) : null;
    } else if (target) {
      const d = comparable.map(p => p.app - p.ref),
        within = (/** @type {ComparablePair} */ p) => Math.abs(p.app - p.ref) <= target.tolerance;
      const b = d.length ? mean(d) : null,
        s = sd(d);
      Object.assign(entry, {
        unit: target.unit,
        tolerance: target.tolerance,
        bias: round(b),
        sd: round(s),
        loaLow: s === null || b === null ? null : round(b - LOA_Z * s),
        loaHigh: s === null || b === null ? null : round(b + LOA_Z * s),
        largestAbsError: d.length ? round(Math.max(...d.map(Math.abs))) : null,
        shareWithinTolerance: d.length ? round(comparable.filter(within).length / d.length) : null,
        byConfidence: Object.fromEntries(
          ["GREEN", "AMBER", "RED"].map(c => {
            const g = comparable.filter(p => p.confidence === c);
            return [
              c,
              { n: g.length, shareWithinTolerance: g.length ? round(g.filter(within).length / g.length) : null },
            ];
          }),
        ),
      });
    } else entry.note = "no accuracy target for this test";
    out[test] = entry;
  }
  return out;
}

/** @param {string[]} a @returns {Record<string, number>} */
const countBy = a => a.reduce((m, k) => ((m[k] = (m[k] || 0) + 1), m), /** @type {Record<string, number>} */ ({}));

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [appPath, refPath] = process.argv.slice(2).filter(a => !a.startsWith("--"));
  if (!appPath || !refPath) {
    console.error("usage: node tools/validation/agreement.mjs results.csv reference.csv [--json]");
    process.exit(2);
  }
  const { pairs, problems } = join(
    parseCsv(fs.readFileSync(appPath, "utf8")),
    parseCsv(fs.readFileSync(refPath, "utf8")),
  );
  console.log(JSON.stringify({ pairs: pairs.length, problems, perTest: agreement(pairs) }, null, 2));
  process.exit(problems.length ? 1 : 0);
}
