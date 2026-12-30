// The evidence of one take: gathered while recording, kept with the attempt, told to the assessor, and its cap on the result
// (src/integrity/continuity.js).
import { describe, it, expect } from "vitest";
import * as K from "@src/integrity/continuity.js";

const T0 = 50_000; // the recorder's start on the page clock; not zero, so a time taken from the wrong origin shows
/**
 * Frame times every `stepMs` from the start to the stop of a recording of `lenMs`.
 * @param {number} lenMs
 * @param {number} [stepMs]
 * @returns {number[]}
 */
const frames = (lenMs, stepMs = 33) => {
  const out = [];
  for (let t = T0 + stepMs; t < T0 + lenMs; t += stepMs) out.push(t);
  return out;
};
/** A 20 s take at 30 fps with nothing wrong, to change one thing at a time. */
const clean = (over = {}) => ({
  startedMs: T0,
  stoppedMs: T0 + 20_000,
  events: [],
  frameTimesMs: frames(20_000),
  fileDurationMs: 19_900,
  ...over,
});

describe("gathering the evidence while recording (newTake)", () => {
  it("keeps what it is told, with the times it is given, and hands back copies", () => {
    const take = K.newTake(T0);
    take.frame(T0 + 30);
    take.note("hidden", T0 + 500);
    take.frame(T0 + 60);
    take.note("visible", T0 + 900);
    const e = take.end(T0 + 2000);
    expect(e).toEqual({
      startedMs: T0,
      stoppedMs: T0 + 2000,
      events: [
        { type: "hidden", tMs: T0 + 500 },
        { type: "visible", tMs: T0 + 900 },
      ],
      frameTimesMs: [T0 + 30, T0 + 60],
      fileDurationMs: null,
    });
    /** @type {number[]} */ (e.frameTimesMs).push(1);
    /** @type {K.TakeEvent[]} */ (e.events).length = 0; // changing what was handed back
    expect(take.end(T0 + 2000)).toMatchObject({
      events: [{ type: "hidden" }, { type: "visible" }],
      frameTimesMs: [T0 + 30, T0 + 60],
    }); // does not change what is kept
  });
  it("does not keep an event of a type the module does not read, or a time that is not a number", () => {
    const take = K.newTake(T0),
      anything = /** @type {any} */ (take);
    take.note("orientation", T0 + 100);
    take.note("hidden", NaN);
    anything.note("hidden", "soon");
    anything.note(null, T0 + 5);
    take.frame(NaN);
    anything.frame("12");
    take.frame(Infinity);
    expect(take.end(T0 + 1000)).toMatchObject({ events: [], frameTimesMs: [] });
  });
  it("the file duration is passed through when it is known", () => {
    expect(K.newTake(T0).end(T0 + 5000, 4900).fileDurationMs).toBe(4900);
  });
  it("what it gathers is what checkContinuity judges: a clean recording, and one that went to the background", () => {
    const run = (/** @type {boolean} */ leave) => {
      const take = K.newTake(T0);
      for (let t = T0 + 33; t < T0 + 10_000; t += 33) {
        if (leave && t > T0 + 4000 && t < T0 + 6500) continue; // no frames while the page is hidden
        take.frame(t);
      }
      if (leave) {
        take.note("hidden", T0 + 4000);
        take.note("visible", T0 + 6500);
      }
      return K.checkContinuity(take.end(T0 + 10_000));
    };
    expect(run(false)).toMatchObject({
      continuous: true,
      findings: [],
      checked: { events: true, frames: true, duration: false },
    });
    const broken = run(true);
    expect(broken.continuous).toBe(false);
    expect(broken.findings.map(f => f.code)).toEqual(["TAKE_APP_IN_BACKGROUND", "TAKE_FRAMES_STOPPED"]);
    expect(broken.findings[0].params).toEqual({ atSec: 4, forSec: 2.5 });
  });
});

describe("what is kept with the attempt (takeSummary)", () => {
  it("is the verdict, the findings, the longest frame gap and how much shorter the file is, and nothing else", () => {
    const c = K.checkContinuity(
      clean({
        events: [
          { type: "hidden", tMs: T0 + 5000 },
          { type: "visible", tMs: T0 + 7500 },
        ],
      }),
    );
    const s = K.takeSummary(c);
    expect(s).toEqual({
      continuous: false,
      findings: [{ code: "TAKE_APP_IN_BACKGROUND", params: { atSec: 5, forSec: 2.5 } }],
      maxFrameGapMs: c.stats.maxFrameGapMs,
      fileMissingMs: 100,
    });
    expect(Object.keys(s).sort()).toEqual(["continuous", "fileMissingMs", "findings", "maxFrameGapMs"]);
  });
  it("is a copy: changing it does not change the check it came from", () => {
    const c = K.checkContinuity(clean({ events: [{ type: "track_ended", tMs: T0 + 3000 }] })),
      s = K.takeSummary(c);
    s.findings[0].params.atSec = 99;
    s.findings.length = 0;
    expect(c.findings).toEqual([{ code: "TAKE_CAMERA_LOST", params: { atSec: 3 } }]);
  });
  it("keeps 'not checked' as null, and survives being stored as JSON", () => {
    const s = K.takeSummary(K.checkContinuity({ startedMs: T0, stoppedMs: T0 + 1000 }));
    expect(s).toEqual({ continuous: null, findings: [], maxFrameGapMs: null, fileMissingMs: null });
    expect(K.takeSummary(K.checkContinuity(clean({ fileDurationMs: Infinity }))).fileMissingMs).toBeNull(); // a file that gave no duration: nothing to compare
    expect(JSON.parse(JSON.stringify(K.takeSummary(K.checkContinuity(clean()))))).toEqual(
      K.takeSummary(K.checkContinuity(clean())),
    );
  });
});

describe("what the assessor is told (firstReportedBreak)", () => {
  it("only a break the phone itself reported: the two findings that rest on an own-design limit are never shown", () => {
    expect([...K.REPORTED_CODES].sort()).toEqual([
      "TAKE_APP_IN_BACKGROUND",
      "TAKE_CAMERA_INTERRUPTED",
      "TAKE_CAMERA_LOST",
      "TAKE_RECORDER_FAILED",
      "TAKE_RECORDER_PAUSED",
    ]);
    expect(K.FINDING_CODES.filter(c => !K.REPORTED_CODES.includes(c)).sort()).toEqual([
      "TAKE_FILE_SHORTER",
      "TAKE_FRAMES_STOPPED",
    ]);
    const limitsOnly = K.checkContinuity(
      clean({ frameTimesMs: frames(20_000).filter(x => x < T0 + 5000 || x > T0 + 9000), fileDurationMs: 12_000 }),
    );
    expect(limitsOnly.continuous).toBe(false);
    expect(limitsOnly.findings.map(f => f.code)).toEqual(["TAKE_FRAMES_STOPPED", "TAKE_FILE_SHORTER"]);
    expect(K.firstReportedBreak(limitsOnly)).toBeNull();
  });
  it("the first one in time order, from a check or from the stored summary", () => {
    const c = K.checkContinuity(
      clean({
        events: [
          { type: "track_ended", tMs: T0 + 9000 },
          { type: "hidden", tMs: T0 + 2000 },
          { type: "visible", tMs: T0 + 3000 },
        ],
        frameTimesMs: [],
      }),
    );
    expect(K.firstReportedBreak(c)).toEqual({ code: "TAKE_APP_IN_BACKGROUND", params: { atSec: 2, forSec: 1 } });
    expect(K.firstReportedBreak(K.takeSummary(c))).toEqual({
      code: "TAKE_APP_IN_BACKGROUND",
      params: { atSec: 2, forSec: 1 },
    });
  });
  it("nothing for a continuous take, a take that was not checked, or no check at all", () => {
    expect(K.firstReportedBreak(K.checkContinuity(clean()))).toBeNull();
    expect(K.firstReportedBreak(K.checkContinuity({ startedMs: T0, stoppedMs: T0 + 1000 }))).toBeNull();
    for (const nothing of /** @type {any[]} */ ([null, undefined, {}, { findings: "x" }, { findings: [null, {}] }]))
      expect(K.firstReportedBreak(nothing)).toBeNull();
  });
});

describe("an interrupted recording caps a green result at amber (applyTakeBreak)", () => {
  const green = () => ({
    valid: true,
    value: 22,
    unit: "reps",
    confidence: "GREEN",
    reasons: [],
    method: { code: "METHOD_SITUPS" },
  });
  const broke = (/** @type {any[]} */ events) => K.takeSummary(K.checkContinuity(clean({ events })));
  const away = [
    { type: "hidden", tMs: T0 + 5000 },
    { type: "visible", tMs: T0 + 7500 },
  ];

  it("a break the phone reported turns a green result amber and names the break, with when and for how long", () => {
    const r = K.applyTakeBreak(green(), broke(away));
    expect(r).toMatchObject({
      valid: true,
      value: 22,
      confidence: "AMBER",
      reasons: [{ code: "TAKE_APP_IN_BACKGROUND", params: { atSec: 5, forSec: 2.5 } }],
    });
  });
  it("works for each of the five breaks the phone reports", () => {
    const cases = /** @type {Array<[any[], string]>} */ ([
      [
        [
          { type: "track_muted", tMs: T0 + 1000 },
          { type: "track_unmuted", tMs: T0 + 2000 },
        ],
        "TAKE_CAMERA_INTERRUPTED",
      ],
      [
        [
          { type: "recorder_paused", tMs: T0 + 1000 },
          { type: "recorder_resumed", tMs: T0 + 2000 },
        ],
        "TAKE_RECORDER_PAUSED",
      ],
      [[{ type: "track_ended", tMs: T0 + 3000 }], "TAKE_CAMERA_LOST"],
      [[{ type: "recorder_error", tMs: T0 + 3000 }], "TAKE_RECORDER_FAILED"],
      [away, "TAKE_APP_IN_BACKGROUND"],
    ]);
    for (const [events, code] of cases)
      expect(K.applyTakeBreak(green(), broke(events)).reasons, code).toMatchObject([{ code }]);
  });
  it("names the first break in time when there are several, and keeps the reasons the result already had", () => {
    const r = K.applyTakeBreak(
      { ...green(), reasons: [{ code: "SHORT_CLIP" }] },
      broke([{ type: "track_ended", tMs: T0 + 9000 }, ...away]),
    );
    expect(r.reasons.map(x => x.code)).toEqual(["SHORT_CLIP", "TAKE_APP_IN_BACKGROUND"]);
  });
  it("leaves a result alone when the take was continuous, was not checked, or only broke by the app's own limits", () => {
    expect(K.applyTakeBreak(green(), broke([]))).toEqual(green());
    expect(
      K.applyTakeBreak(green(), K.takeSummary(K.checkContinuity({ startedMs: T0, stoppedMs: T0 + 1000 }))),
    ).toEqual(green());
    const limitsOnly = K.takeSummary(
      K.checkContinuity(
        clean({ frameTimesMs: frames(20_000).filter(x => x < T0 + 5000 || x > T0 + 9000), fileDurationMs: 12_000 }),
      ),
    );
    expect(limitsOnly.continuous).toBe(false);
    expect(K.applyTakeBreak(green(), limitsOnly)).toEqual(green()); // an unmeasured limit never changes a result
    expect(K.applyTakeBreak(green(), null)).toEqual(green());
    expect(K.applyTakeBreak(green(), undefined)).toEqual(green());
  });
  it("never raises a confidence, never rejects, and an amber or red result is left as it was", () => {
    const amber = { ...green(), confidence: "AMBER", reasons: [{ code: "SHORT_CLIP" }] },
      red = { valid: false, value: null, confidence: "RED", reasons: [{ code: "NO_START" }] };
    expect(K.applyTakeBreak(amber, broke(away))).toEqual(amber);
    expect(K.applyTakeBreak(red, broke(away))).toEqual(red);
    expect(K.applyTakeBreak({ ...green(), valid: false }, broke(away))).toMatchObject({
      valid: false,
      confidence: "GREEN",
    });
    expect(K.applyTakeBreak(null, broke(away))).toBeNull();
    expect(K.applyTakeBreak(undefined, broke(away))).toBeUndefined();
  });
  it("does not change its input", () => {
    const input = green(),
      before = JSON.stringify(input);
    K.applyTakeBreak(input, broke(away));
    expect(JSON.stringify(input)).toBe(before);
  });
  it("keeps everything else of the result, such as its method and its numbers", () => {
    const r = K.applyTakeBreak({ ...green(), audit: [{ code: "REP_VALID" }], meta: { fps: 30 } }, broke(away));
    expect(r).toMatchObject({
      method: { code: "METHOD_SITUPS" },
      audit: [{ code: "REP_VALID" }],
      meta: { fps: 30 },
      value: 22,
      unit: "reps",
    });
  });
});
