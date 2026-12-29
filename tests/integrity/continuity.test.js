// Was the recording one continuous take (Concept Note 6.3)? The evidence is what the page can note while it records:
// page and camera events,
// the times of the frames the analysis saw, and the duration the stored file reports. Synthetic data only.
import { describe, it, expect } from "vitest";
import fc from "fast-check";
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
/** @param {K.Continuity} r */
const codes = r => r.findings.map(f => f.code);

describe("a clean take", () => {
  it("is continuous: no events, frames all the way, the file as long as the recording", () => {
    const r = K.checkContinuity(clean());
    expect(r).toMatchObject({
      continuous: true,
      findings: [],
      checked: { events: true, frames: true, duration: true },
    });
    expect(r.stats).toMatchObject({ wallMs: 20_000, fileDurationMs: 19_900, missingMs: 100 });
    expect(r.stats.frames).toBe(frames(20_000).length);
    expect(r.stats.maxFrameGapMs).toBeLessThanOrEqual(34);
  });
  it("is continuous on the slowest phone a test accepts for green: 5 fps", () => {
    expect(K.checkContinuity(clean({ frameTimesMs: frames(20_000, 200) })).continuous).toBe(true);
  });
  it("does not change its input", () => {
    const take = clean({
        events: [
          { type: "hidden", tMs: T0 + 2000 },
          { type: "visible", tMs: T0 + 3000 },
        ],
      }),
      before = JSON.stringify(take);
    K.checkContinuity(take);
    expect(JSON.stringify(take)).toBe(before);
  });
});

describe("events that break the take", () => {
  it("the app in the background: when it left and for how long", () => {
    const r = K.checkContinuity(
      clean({
        events: [
          { type: "hidden", tMs: T0 + 5000 },
          { type: "visible", tMs: T0 + 7500 },
        ],
      }),
    );
    expect(r.continuous).toBe(false);
    expect(r.findings).toEqual([{ code: "TAKE_APP_IN_BACKGROUND", params: { atSec: 5, forSec: 2.5 } }]);
  });
  it("the camera taken by something else (track muted, then back)", () => {
    const r = K.checkContinuity(
      clean({
        events: [
          { type: "track_muted", tMs: T0 + 1200 },
          { type: "track_unmuted", tMs: T0 + 1900 },
        ],
      }),
    );
    expect(r.findings).toEqual([{ code: "TAKE_CAMERA_INTERRUPTED", params: { atSec: 1.2, forSec: 0.7 } }]);
  });
  it("the recorder paused and resumed", () => {
    const r = K.checkContinuity(
      clean({
        events: [
          { type: "recorder_paused", tMs: T0 + 3000 },
          { type: "recorder_resumed", tMs: T0 + 3400 },
        ],
      }),
    );
    expect(r.findings).toEqual([{ code: "TAKE_RECORDER_PAUSED", params: { atSec: 3, forSec: 0.4 } }]);
  });
  it("a break still open when the recording stops lasts until the stop", () => {
    const r = K.checkContinuity(clean({ events: [{ type: "hidden", tMs: T0 + 18_000 }] }));
    expect(r.findings).toEqual([{ code: "TAKE_APP_IN_BACKGROUND", params: { atSec: 18, forSec: 2 } }]);
  });
  it("the camera lost and the recorder failing have no end: only when", () => {
    const r = K.checkContinuity(
      clean({
        events: [
          { type: "recorder_error", tMs: T0 + 9000 },
          { type: "track_ended", tMs: T0 + 4000 },
        ],
      }),
    );
    expect(r.findings).toEqual([
      { code: "TAKE_CAMERA_LOST", params: { atSec: 4 } },
      { code: "TAKE_RECORDER_FAILED", params: { atSec: 9 } },
    ]);
  });
  it("two breaks of the same kind are two findings, in time order, whatever order the events were noted in", () => {
    const events = [
      { type: "visible", tMs: T0 + 12_500 },
      { type: "hidden", tMs: T0 + 2000 },
      { type: "hidden", tMs: T0 + 12_000 },
      { type: "visible", tMs: T0 + 2300 },
    ];
    expect(K.checkContinuity(clean({ events })).findings).toEqual([
      { code: "TAKE_APP_IN_BACKGROUND", params: { atSec: 2, forSec: 0.3 } },
      { code: "TAKE_APP_IN_BACKGROUND", params: { atSec: 12, forSec: 0.5 } },
    ]);
  });
  it("a second 'hidden' before the 'visible' is the same break, counted from the first", () => {
    const r = K.checkContinuity(
      clean({
        events: [
          { type: "hidden", tMs: T0 + 2000 },
          { type: "hidden", tMs: T0 + 2500 },
          { type: "visible", tMs: T0 + 3000 },
        ],
      }),
    );
    expect(r.findings).toEqual([{ code: "TAKE_APP_IN_BACKGROUND", params: { atSec: 2, forSec: 1 } }]);
  });
  it("different kinds of break at once are each reported", () => {
    const events = [
      { type: "hidden", tMs: T0 + 2000 },
      { type: "track_muted", tMs: T0 + 2100 },
      { type: "track_unmuted", tMs: T0 + 4000 },
      { type: "visible", tMs: T0 + 4100 },
    ];
    expect(codes(K.checkContinuity(clean({ events })))).toEqual(["TAKE_APP_IN_BACKGROUND", "TAKE_CAMERA_INTERRUPTED"]);
  });
});

describe("events that do not break the take", () => {
  it("what happened before the recorder started, or at or after its stop, is not part of the take", () => {
    // The page stops the camera right after the recorder (finishRecording), so 'track_ended' at the stop is the
    // normal end.
    const events = [
      { type: "hidden", tMs: T0 - 5000 },
      { type: "visible", tMs: T0 - 4000 },
      { type: "track_ended", tMs: T0 + 20_000 },
      { type: "hidden", tMs: T0 + 20_500 },
    ];
    expect(K.checkContinuity(clean({ events }))).toMatchObject({ continuous: true, findings: [] });
  });
  it("a closing event with nothing open, and an event of an unknown type, are ignored", () => {
    const events = [
      { type: "visible", tMs: T0 + 1000 },
      { type: "track_unmuted", tMs: T0 + 1500 },
      { type: "orientation", tMs: T0 + 2000 },
    ];
    expect(K.checkContinuity(clean({ events })).continuous).toBe(true);
  });
  it("rubbish entries are skipped, never a crash", () => {
    const events = /** @type {any} */ ([
      null,
      undefined,
      {},
      { type: 7, tMs: T0 + 1000 },
      { type: "hidden", tMs: NaN },
      { type: "hidden", tMs: "soon" },
    ]);
    expect(K.checkContinuity(clean({ events }))).toMatchObject({ continuous: true, findings: [] });
  });
  it("the list of event types is exactly what the module reads", () => {
    expect([...K.EVENT_TYPES].sort()).toEqual([
      "hidden",
      "recorder_error",
      "recorder_paused",
      "recorder_resumed",
      "track_ended",
      "track_muted",
      "track_unmuted",
      "visible",
    ]);
  });
});

describe("frames that stop arriving", () => {
  it("a gap longer than the limit in the middle: where it started, how long, how many", () => {
    const t = frames(20_000).filter(x => x <= T0 + 8000 || x >= T0 + 10_500);
    const r = K.checkContinuity(clean({ frameTimesMs: t }));
    expect(r.continuous).toBe(false);
    expect(r.findings).toHaveLength(1);
    expect(r.findings[0].code).toBe("TAKE_FRAMES_STOPPED");
    expect(r.findings[0].params).toMatchObject({ gaps: 1, maxSec: 1 });
    expect(r.findings[0].params.atSec).toBeCloseTo(8, 0);
    expect(r.findings[0].params.forSec).toBeCloseTo(2.5, 0);
    expect(r.stats.maxFrameGapMs).toBeGreaterThan(2400);
  });
  it("a gap of exactly the limit is still continuous; one millisecond more is not", () => {
    const at = (/** @type {number} */ gap) =>
      K.checkContinuity({
        startedMs: 0,
        stoppedMs: 3000,
        frameTimesMs: [500, 1000, 1000 + gap, 1000 + gap + 500].filter(x => x <= 3000),
      });
    expect(at(1000).continuous).toBe(true);
    expect(at(1001)).toMatchObject({ continuous: false, findings: [{ code: "TAKE_FRAMES_STOPPED" }] });
  });
  it("frames that start late or stop early count: the recorder's start and stop are the two ends", () => {
    const late = K.checkContinuity(clean({ frameTimesMs: frames(20_000).filter(x => x >= T0 + 3000) }));
    expect(late.findings[0]).toMatchObject({ code: "TAKE_FRAMES_STOPPED", params: { atSec: 0 } });
    const early = K.checkContinuity(clean({ frameTimesMs: frames(20_000).filter(x => x <= T0 + 15_000) }));
    expect(early.findings[0].params.atSec).toBeCloseTo(15, 0);
    expect(early.findings[0].params.forSec).toBeCloseTo(5, 0);
  });
  it("several gaps: the longest is described and all are counted", () => {
    const t = frames(20_000).filter(x => !(x > T0 + 2000 && x < T0 + 3500) && !(x > T0 + 9000 && x < T0 + 13_000));
    const f = K.checkContinuity(clean({ frameTimesMs: t })).findings[0];
    expect(f.params.gaps).toBe(2);
    expect(f.params.atSec).toBeCloseTo(9, 0);
  });
  it("no frame at all in a recording is one gap from start to stop", () => {
    const r = K.checkContinuity(clean({ frameTimesMs: [] }));
    expect(r.findings).toEqual([{ code: "TAKE_FRAMES_STOPPED", params: { atSec: 0, forSec: 20, gaps: 1, maxSec: 1 } }]);
    expect(r.stats.frames).toBe(0);
  });
  it("frame times out of order, outside the recording or not numbers do not invent a gap", () => {
    const t = /** @type {any} */ ([...frames(20_000).reverse(), T0 - 9000, T0 + 99_000, NaN, "x", null]);
    expect(K.checkContinuity(clean({ frameTimesMs: t }))).toMatchObject({
      continuous: true,
      stats: { frames: frames(20_000).length },
    });
  });
  it("the limit can be given: a slower loop is allowed a longer gap", () => {
    const t = frames(20_000, 1500);
    expect(K.checkContinuity(clean({ frameTimesMs: t })).continuous).toBe(false);
    expect(K.checkContinuity(clean({ frameTimesMs: t }), { maxFrameGapMs: 2000 }).continuous).toBe(true);
  });
});

describe("the stored file against the recording time", () => {
  it("a file shorter than the recording by more than the allowance is not continuous", () => {
    const r = K.checkContinuity(clean({ fileDurationMs: 15_000 }));
    expect(r.findings).toEqual([
      { code: "TAKE_FILE_SHORTER", params: { recordedSec: 20, fileSec: 15, missingSec: 5, allowedSec: 1 } },
    ]);
    expect(r.stats.missingMs).toBe(5000);
  });
  it("the allowance is one second on a short clip: exactly that is fine, a millisecond more is not", () => {
    expect(K.checkContinuity(clean({ fileDurationMs: 19_000 })).continuous).toBe(true);
    expect(K.checkContinuity(clean({ fileDurationMs: 18_999 })).continuous).toBe(false);
  });
  it("the allowance grows with a long recording: 3 % of the 17 minute run", () => {
    const len = 17 * 60_000,
      take = (/** @type {object} */ over) => ({ startedMs: T0, stoppedMs: T0 + len, events: [], ...over });
    expect(K.DURATION_TOLERANCE_SHARE * len).toBe(30_600);
    expect(K.checkContinuity(take({ fileDurationMs: len - 30_600 })).continuous).toBe(true);
    expect(K.checkContinuity(take({ fileDurationMs: len - 30_601 })).findings[0]).toMatchObject({
      code: "TAKE_FILE_SHORTER",
      params: { allowedSec: 30.6 },
    });
  });
  it("a file longer than the recording time is not a break", () => {
    expect(K.checkContinuity(clean({ fileDurationMs: 20_400 }))).toMatchObject({
      continuous: true,
      stats: { missingMs: -400 },
    });
  });
  it("the allowance can be given", () => {
    expect(K.checkContinuity(clean({ fileDurationMs: 18_000 }), { toleranceFloorMs: 2500 }).continuous).toBe(true);
    expect(
      K.checkContinuity(clean({ fileDurationMs: 18_000 }), { toleranceFloorMs: 0, toleranceShare: 0.2 }).continuous,
    ).toBe(true);
  });
});

describe("what was not gathered is not counted against the take", () => {
  it("a duration that could not be read (null, 0, Infinity as a WebM without a duration gives, NaN): that check did not run", () => {
    for (const d of [null, undefined, 0, -1, Infinity, NaN]) {
      const r = K.checkContinuity(clean({ fileDurationMs: /** @type {any} */ (d) }));
      expect(r, String(d)).toMatchObject({
        continuous: true,
        checked: { duration: false },
        stats: { fileDurationMs: null, missingMs: null },
      });
    }
  });
  it("no frame times gathered: that check did not run, which is not the same as no frame seen", () => {
    const r = K.checkContinuity(clean({ frameTimesMs: null }));
    expect(r).toMatchObject({
      continuous: true,
      checked: { frames: false },
      stats: { frames: null, maxFrameGapMs: null },
    });
  });
  it("nothing gathered at all: the answer is null, not true", () => {
    expect(K.checkContinuity({ startedMs: T0, stoppedMs: T0 + 20_000 })).toMatchObject({
      continuous: null,
      findings: [],
      checked: { events: false, frames: false, duration: false },
      stats: { wallMs: 20_000 },
    });
  });
  it("no recording window (missing, not numbers, stop not after start): null, and no check runs", () => {
    // Each window replaces the one of a take that would otherwise be judged broken, so a check that ran would show.
    const windows = /** @type {any[]} */ ([
      { startedMs: undefined, stoppedMs: undefined },
      { startedMs: T0, stoppedMs: undefined },
      { startedMs: T0, stoppedMs: T0 },
      { startedMs: T0, stoppedMs: T0 - 1 },
      { startedMs: NaN, stoppedMs: 5 },
      { startedMs: "0", stoppedMs: 5 },
    ]);
    for (const w of windows) {
      const r = K.checkContinuity({ ...clean({ frameTimesMs: [], fileDurationMs: 100 }), ...w });
      expect(r, JSON.stringify(w)).toMatchObject({
        continuous: null,
        findings: [],
        checked: { events: false, frames: false, duration: false },
        stats: { wallMs: null },
      });
    }
    for (const nothing of /** @type {any[]} */ ([null, undefined, {}]))
      expect(K.checkContinuity(nothing).continuous).toBeNull();
  });
});

describe("the findings", () => {
  it("come in the order events, frames, duration", () => {
    const r = K.checkContinuity(
      clean({
        events: [
          { type: "hidden", tMs: T0 + 5000 },
          { type: "visible", tMs: T0 + 9000 },
        ],
        frameTimesMs: frames(20_000).filter(x => x < T0 + 5000 || x > T0 + 9000),
        fileDurationMs: 16_000,
      }),
    );
    expect(codes(r)).toEqual(["TAKE_APP_IN_BACKGROUND", "TAKE_FRAMES_STOPPED", "TAKE_FILE_SHORTER"]);
  });
  it("carry only codes of the published list, and only finite numbers", () => {
    const r = K.checkContinuity(
      clean({
        events: K.EVENT_TYPES.map((type, i) => ({ type, tMs: T0 + 1000 + i * 700 })),
        frameTimesMs: [],
        fileDurationMs: 100,
      }),
    );
    expect(new Set(codes(r))).toEqual(new Set(K.FINDING_CODES));
    for (const f of r.findings)
      for (const v of Object.values(f.params)) expect(Number.isFinite(v), `${f.code} ${v}`).toBe(true);
  });
  it("the published list has every code once", () => {
    expect([...K.FINDING_CODES].sort()).toEqual([
      "TAKE_APP_IN_BACKGROUND",
      "TAKE_CAMERA_INTERRUPTED",
      "TAKE_CAMERA_LOST",
      "TAKE_FILE_SHORTER",
      "TAKE_FRAMES_STOPPED",
      "TAKE_RECORDER_FAILED",
      "TAKE_RECORDER_PAUSED",
    ]);
  });
});

describe("properties", () => {
  const takeArb = fc
    .record({
      lenMs: fc.integer({ min: 1, max: 1_100_000 }),
      events: fc.option(
        fc.array(
          fc.record({
            type: fc.constantFrom(...K.EVENT_TYPES, "other"),
            off: fc.integer({ min: -5000, max: 1_200_000 }),
          }),
          { maxLength: 12 },
        ),
        { nil: null },
      ),
      frameOffs: fc.option(fc.array(fc.integer({ min: -5000, max: 1_200_000 }), { maxLength: 60 }), { nil: null }),
      fileDurationMs: fc.option(fc.oneof(fc.integer({ min: -10, max: 1_200_000 }), fc.constantFrom(NaN, Infinity)), {
        nil: null,
      }),
    })
    .map(a => ({
      startedMs: T0,
      stoppedMs: T0 + a.lenMs,
      events: a.events && a.events.map(e => ({ type: e.type, tMs: T0 + e.off })),
      frameTimesMs: a.frameOffs && a.frameOffs.map(o => T0 + o),
      fileDurationMs: a.fileDurationMs,
    }));

  it("continuous is false exactly when there is a finding, and null exactly when no check ran and there is none", () => {
    fc.assert(
      fc.property(takeArb, take => {
        const r = K.checkContinuity(take),
          any = r.checked.events || r.checked.frames || r.checked.duration;
        return (
          (r.continuous === false) === r.findings.length > 0 &&
          (r.continuous === null) === (!any && r.findings.length === 0)
        );
      }),
      { numRuns: 300 },
    );
  });
  it("every time in a finding lies inside the recording, and no break is longer than it", () => {
    fc.assert(
      fc.property(takeArb, take => {
        const r = K.checkContinuity(take),
          len = (take.stoppedMs - take.startedMs) / 1000 + 0.0501; // 0.05: the one-decimal rounding (a time of 350 ms reads 0.4 s); the rest: 0.35 + 0.05 is just under 0.4 in floating point
        return r.findings.every(
          f =>
            (f.params.atSec === undefined || (f.params.atSec >= 0 && f.params.atSec <= len)) &&
            (f.params.forSec === undefined || (f.params.forSec >= 0 && f.params.forSec <= len)),
        );
      }),
      { numRuns: 300 },
    );
  });
  it("a break that lasts the whole of a very short recording is rounded to one decimal, never past it by more than the rounding", () => {
    for (const lenMs of [1, 49, 50, 149, 150, 250, 350, 351, 1050]) {
      const f = K.checkContinuity({ startedMs: T0, stoppedMs: T0 + lenMs, events: [{ type: "hidden", tMs: T0 }] })
        .findings[0];
      expect(f, String(lenMs)).toEqual({
        code: "TAKE_APP_IN_BACKGROUND",
        params: { atSec: 0, forSec: Math.round(lenMs / 100) / 10 },
      });
      expect(Math.abs(f.params.forSec * 1000 - lenMs), String(lenMs)).toBeLessThanOrEqual(50);
    }
  });
  it("evenly spaced frames no further apart than the limit, with no events, are always continuous", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1000, max: 120_000 }),
        fc.integer({ min: 5, max: K.MAX_FRAME_GAP_MS }),
        (lenMs, step) => {
          const t = [];
          for (let x = T0 + step; x < T0 + lenMs; x += step) t.push(x);
          return (
            K.checkContinuity({ startedMs: T0, stoppedMs: T0 + lenMs, events: [], frameTimesMs: t }).continuous === true
          );
        },
      ),
      { numRuns: 200 },
    );
  });
  it("removing frames never makes a broken take continuous", () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 0, max: 30_000 }), { maxLength: 80 }),
        fc.integer({ min: 0, max: 79 }),
        (offs, drop) => {
          const all = offs.map(o => T0 + o),
            fewer = all.filter((_, i) => i !== drop),
            take = (/** @type {number[]} */ t) => ({ startedMs: T0, stoppedMs: T0 + 30_000, frameTimesMs: t });
          return (
            K.checkContinuity(take(all)).continuous !== false || K.checkContinuity(take(fewer)).continuous === false
          );
        },
      ),
      { numRuns: 300 },
    );
  });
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
