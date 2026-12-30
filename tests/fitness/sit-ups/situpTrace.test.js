// The debug-only sit-up angle trace and its replay tool (STEP2 J-E): "a per-frame angle trace CSV per sit-up attempt
// (numbers only: time, angles,
// ratios, visibility flags, phase, rep events) plus tools/validation/situp_replay.mjs to re-score a trace with
// different thresholds".
// Synthetic frames only: the traces here are made from tests/helpers/gen.js, never from footage.
import { appText } from "../../helpers/source.js";
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { runTool } from "../../helpers/cli.js";
import { newSitUpCount, stepSitUpCount } from "@src/tests/sit-ups/counter.js";
import { sitUpResult } from "@src/tests/sit-ups/countResult.js";
import {
  TRACE_MAGIC,
  TRACE_COLUMNS,
  traceRow,
  traceCsv,
  parseTraceCsv,
  eventLabel,
  scaleFromLegPx,
} from "../../../web/debug/situpTrace.js";
import { replay, parseSets } from "../../../tools/validation/situp_replay.mjs";
import { situpFrames } from "../../helpers/gen.js";

/** @typedef {import("@src/tests/sit-ups/counter.js").SitUpFrame} SitUpFrame */
const SCALE = { cmPerPx: 0.2 };
/**
 * What the page does in a debug build: step the live counter on each frame and keep a row per frame.
 * @param {SitUpFrame[]} frames @param {number} goMs
 */
function trace(frames, goMs = 0) {
  let S = newSitUpCount({ windowSec: 45, goMs });
  /** @type {string[][]} */
  const rows = [];
  for (const f of frames) {
    const r = stepSitUpCount(S, f);
    S = r.state;
    rows.push(traceRow(f, S.phase, eventLabel(r.event)));
  }
  return {
    csv: traceCsv({ windowSec: 45, goMs, cmPerPx: SCALE.cmPerPx }, rows),
    live: sitUpResult(S, { scale: SCALE }),
  };
}
/** @param {Parameters<typeof situpFrames>[0]} o @returns {SitUpFrame[]} */
const gen = o => /** @type {SitUpFrame[]} */ (situpFrames(o));

describe("the trace file", () => {
  const { csv } = trace(gen({ seconds: 20 }));
  const lines = csv.trim().split("\n");
  it("starts with its marker, the window and the scale, then the column names", () => {
    expect(lines[0]).toBe("# " + TRACE_MAGIC);
    expect(lines[1]).toBe("# window_sec=45 go_ms=0 cm_per_px=0.2");
    expect(csv, "the athlete's height is not in the file").not.toMatch(/height/i);
    expect(lines[2]).toBe(TRACE_COLUMNS.join(","));
  });
  it("has one row per frame (600 frames of a 20 s set at 30 fps)", () => {
    expect(lines.length - 3).toBe(600);
  });
  it("holds numbers only: every cell is a number, empty (not seen) or one of the fixed words for the phase and the rep event", () => {
    const phase = TRACE_COLUMNS.indexOf("phase"),
      event = TRACE_COLUMNS.indexOf("event");
    for (const l of lines.slice(3)) {
      const cells = l.split(",");
      expect(cells.length).toBe(TRACE_COLUMNS.length);
      cells.forEach((c, i) => {
        if (i === phase) expect(c).toMatch(/^(PRE|WAIT|DOWN|UP)$/);
        else if (i === event)
          expect(c).toMatch(/^(|go|time_up|rep_ok|rep_incomplete|rep_foul:[0-9a-z-]+(\+[0-9a-z-]+)*)$/);
        else expect(c).toMatch(/^(-?\d+(\.\d+)?(e-?\d+)?)?$/);
      });
    }
  });
  it("marks what was seen: a wrist that is not seen is an empty cell and a 0 flag", () => {
    const f = gen({ seconds: 1, wrist: null })[5];
    const row = traceRow(f, "WAIT", "");
    expect(row[TRACE_COLUMNS.indexOf("wrist_ear")]).toBe("");
    expect(row[TRACE_COLUMNS.indexOf("wrist_seen")]).toBe("0");
    expect(row[TRACE_COLUMNS.indexOf("elbow_seen")]).toBe("1");
    expect(row[TRACE_COLUMNS.indexOf("heel_seen")]).toBe("1");
    expect(row[TRACE_COLUMNS.indexOf("buttock_seen")]).toBe("1");
    const hidden = traceRow(gen({ seconds: 1, heelSeen: false })[5], "WAIT", "");
    expect([
      hidden[TRACE_COLUMNS.indexOf("heel_seen")],
      hidden[TRACE_COLUMNS.indexOf("buttock_seen")],
      hidden[TRACE_COLUMNS.indexOf("heel_buttock_px")],
    ]).toEqual(["0", "0", ""]);
  });
  it("names the columns the replay and the validation plan use", () => {
    for (const c of [
      "t_ms",
      "torso_deg",
      "hip_deg",
      "elbow_knee",
      "wrist_ear",
      "elbow_y",
      "floor_y",
      "elbow_fwd",
      "heel_buttock_px",
      "leg_px",
      "heel_seen",
      "buttock_seen",
    ])
      expect(TRACE_COLUMNS, c).toContain(c);
  });
  it("records the rep events: 22 finished reps, each with its verdict", () => {
    const { csv: full } = trace(gen({ seconds: 50 }));
    expect(full.split("\n").filter(l => l.endsWith(",rep_ok")).length).toBe(22);
  });
  it("an incomplete rep is named incomplete in the event, not by a rule", () => {
    const { csv: inc } = trace(gen({ seconds: 6, elbowKneeTop: 0.9 }));
    expect(inc).toMatch(/,rep_incomplete\n/);
    expect(inc).not.toMatch(/rep_foul:2b/);
  });
  it("a fouled rep is named by its rule in the event", () => {
    const { csv: foul } = trace(gen({ seconds: 6, wrist: 1.3 }));
    expect(foul).toMatch(/,rep_foul:2a\n/);
  });
});

describe("the scale in the header is derived from the leg, not the height", () => {
  it("scaleFromLegPx gives cm per pixel from the measured height and the median leg length in pixels (rounded), and null with no height", () => {
    const rows = gen({ seconds: 1 }).map(f => traceRow(f, "WAIT", ""));
    expect(scaleFromLegPx(rows, 170)).toBeCloseTo((0.475 * 170) / 400, 3);
    expect(scaleFromLegPx(rows, null)).toBeNull();
    expect(scaleFromLegPx([], 170)).toBeNull();
    expect(String(scaleFromLegPx(rows, 170))).not.toContain("170");
  });
});

describe("parsing a trace gives the frames back", () => {
  it("round-trips the numbers the counter reads", () => {
    const frames = gen({ seconds: 12, noise: 2 });
    const { csv } = trace(frames);
    const p = parseTraceCsv(csv);
    expect(p.meta).toEqual({ windowSec: 45, goMs: 0, cmPerPx: 0.2 });
    expect(p.frames.length).toBe(frames.length);
    p.frames.forEach((g, i) => {
      const f = frames[i];
      expect(g.t).toBeCloseTo(f.t, 3);
      expect(g.torsoDeg).toBeCloseTo(f.torsoDeg, 3);
      expect(g.hipDeg).toBeCloseTo(f.hipDeg, 3);
      expect(g.elbowY).toBeCloseTo(/** @type {number} */ (f.elbowY), 3);
      expect(g.postureOk).toBe(true);
    });
  });
  it("keeps a landmark that was not seen as null, not as zero", () => {
    const { csv } = trace(gen({ seconds: 2, wrist: null, heelButtockPx: null }));
    const g = parseTraceCsv(csv).frames[3];
    expect([g.wristEar, g.heelButtockPx]).toEqual([null, null]);
  });
  it("refuses a file that is not a sit-up trace (fail closed)", () => {
    expect(() => parseTraceCsv("a,b\n1,2\n")).toThrow(/trace/i);
    expect(() =>
      parseTraceCsv("# " + TRACE_MAGIC + "\n# window_sec=45 go_ms=0 cm_per_px=\nwrong,columns\n1,2\n"),
    ).toThrow(/column/i);
  });
});

describe("the replay tool re-scores a trace with other thresholds", () => {
  const { csv, live } = trace(gen({ seconds: 50, wrist: 0.5 }));
  it("with the thresholds the page used, it reproduces the live result", () => {
    const r = replay(csv, {});
    expect([r.counted, r.fouled, r.confidence]).toEqual([live.value ?? 0, 22, live.confidence]);
  });
  it("with WRIST_EAR_MAX_RATIO raised to 0.6 the same trace counts 22 reps", () => {
    const r = replay(csv, { WRIST_EAR_MAX_RATIO: 0.6 });
    expect([r.counted, r.fouled]).toEqual([22, 0]);
  });
  it("lists every rep with its foul codes, so two threshold sets can be compared", () => {
    const r = replay(csv, {});
    expect(r.reps[0]).toEqual({ n: 1, valid: false, fouls: ["2a"], incomplete: false, unverified: [] });
    expect(replay(csv, { WRIST_EAR_MAX_RATIO: 0.6 }).reps[0].valid).toBe(true);
  });
  it("takes the window and the scale from the trace, and lets the command line change them", () => {
    expect(replay(csv, {}, { windowSec: 30 }).windowSec).toBe(30);
    expect(replay(csv, {}).windowSec).toBe(45);
  });
  it("refuses a threshold name it does not know (fail closed, no silent ignore)", () => {
    expect(() => replay(csv, { NOT_A_THRESHOLD: 1 })).toThrow(/NOT_A_THRESHOLD/);
  });
  it("reads --set NAME=value pairs", () => {
    expect(parseSets(["WRIST_EAR_MAX_RATIO=0.6", "PUSHOFF_TORSO_RISE_DEG=20"])).toEqual({
      WRIST_EAR_MAX_RATIO: 0.6,
      PUSHOFF_TORSO_RISE_DEG: 20,
    });
    expect(() => parseSets(["nope"])).toThrow(/NAME=value/);
    expect(() => parseSets(["A=x"])).toThrow(/number/);
  });
});

describe("the replay tool on the command line", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "situp-replay-"));
  const TOOL = path.resolve(import.meta.dirname, "../../../tools/validation/situp_replay.mjs");
  const file = path.join(dir, "synthetic_trace.csv");
  fs.writeFileSync(file, trace(gen({ seconds: 50, wrist: 0.5 })).csv);
  it("prints the score as JSON, numbers and codes only", async () => {
    const r = await runTool(TOOL, [file, "--set", "WRIST_EAR_MAX_RATIO=0.6"]);
    expect(r.status).toBe(0);
    const out = JSON.parse(r.stdout);
    expect([out.counted, out.fouled, out.windowSec]).toEqual([22, 0, 45]);
  });
  it("exits 1 with a message for a bad threshold or a file that is not a trace", async () => {
    const junk = path.join(dir, "junk.csv");
    fs.writeFileSync(junk, "hello\n");
    const all = await Promise.all([runTool(TOOL, [file, "--set", "X=1"]), runTool(TOOL, [junk])]);
    expect(all.map(r => r.status)).toEqual([1, 1]);
  });
  it("never opens a video or a photo: it refuses by file type before reading anything", async () => {
    const refused = async (/** @type {string} */ ext) => {
      const f = path.join(dir, "clip" + ext);
      fs.writeFileSync(f, "not a trace");
      const r = await runTool(TOOL, [f]);
      expect(r.status, ext).toBe(1);
      expect(r.stderr, ext).toMatch(/trace CSV/i);
    };
    await Promise.all([".mp4", ".mov", ".webm", ".jpg", ".png"].map(refused));
  });
});

describe("the page reaches the trace only through the debug module", () => {
  const page = appText();
  it("loads it with a dynamic import that can fail (the module is not in a release build) and logs that, never an empty catch", () => {
    expect(page).toMatch(/import\("\.\.\/\.\.\/\.\.\/debug\/situpTrace\.js"\)/);
    expect(page).toMatch(/openSitTrace\(/); // the gate logs SITUP_TRACE_OFF when the import fails (tests/fitness/sit-ups/sitTraceGate.test.js)
    expect(page).not.toContain(TRACE_MAGIC);
  });
});
