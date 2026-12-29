// From what was read of a throw to its result (src/tests/ball-throw/result.js), and the guided steps
// (src/tests/ball-throw/guide.js).
import { describe, it, expect } from "vitest";
import {
  throwResult,
  NOT_READ,
  GRAVITY_AGREE,
  SPREAD_CM,
  GROUND_CM,
  STEP_CM,
  HANDS_APART_CM,
} from "@src/tests/ball-throw/result.js";
import { newThrowGuide, stepThrow, throwWords, TG_FLY_MS, TG_THROW_MS } from "@src/tests/ball-throw/guide.js";
import { throwSumLines } from "@src/tests/ball-throw/pictures.js";
import { applyMeter } from "@src/scoring/confidenceMeter.js";
import { CATALOGUE } from "@src/scoring/reasons.js";
import { REJECTION_CLASS } from "@src/protocol/rejections.js";

const READ = {
  cm: 712.4,
  sdCm: 4,
  releaseCm: 690.2,
  gravityShare: 0.01,
  errPx: 0.6,
  ballCm: 19,
  air: 30,
  by: "bounce",
  floorOffCm: 4,
  facesThrow: false,
  heelsByEdge: true,
  heelSpreadCm: 1,
  handsApartCm: 20,
  overHeadCm: 40,
  stepCm: 2,
};
const O = { heightCm: 170, heightMeasured: true, tiltKnown: true, pitchUpDeg: 0, rollDeg: 0 };
const go = (/** @type {object} */ r = {}, o = {}) =>
    /** @type {any} */ (throwResult({ ok: true, read: { ...READ, ...r } }, { ...O, ...o })),
  codes = (/** @type {any} */ q) => q.result.reasons.map((/** @type {any} */ r) => r.code);

describe("the result", () => {
  it("a clean throw is green after the meter too: the score is from the heels, the release beside it", () => {
    const { result } = go();
    expect(result.value).toBe(712);
    expect(result.confidence).toBe("GREEN");
    expect(result.method).toMatchObject({ code: "METHOD_BALL_FLIGHT", params: { m: 7.124, releaseM: 6.902 } });
    expect(applyMeter({ ...result, unit: "cm" }, "medicine_ball_throw").confidence).toBe("GREEN");
  });
  it("each thing that makes it less sure is amber with its own reason, never green", () => {
    for (const [r, o, code] of /** @type {Array<[object, object, string]>} */ ([
      [{ gravityShare: GRAVITY_AGREE + 0.01 }, {}, "BALL_GRAVITY_DIFFERS"],
      [{ sdCm: SPREAD_CM + 1 }, {}, "BALL_PATH_UNSURE"],
      [{ by: "floor" }, {}, "BALL_TOUCH_FROM_FLOOR"],
      [{ floorOffCm: -GROUND_CM - 1 }, {}, "BALL_GROUND_UNEVEN"],
      [{ heelsByEdge: false }, {}, "BALL_HEELS_UNSURE"],
      [{ facesThrow: true }, {}, "BALL_FACED_THROW"],
      [{ releaseCm: null, handsApartCm: null, overHeadCm: null, stepCm: null }, {}, "BALL_RELEASE_NOT_SEEN"],
      [{ handsApartCm: HANDS_APART_CM + 1 }, {}, "BALL_ONE_HAND"],
      [{ overHeadCm: -20 }, {}, "BALL_LOW_RELEASE"],
      [{ stepCm: STEP_CM + 1 }, {}, "BALL_STEPPED"],
      [{}, { heightMeasured: false }, "NO_TAPE_REFERENCE_AGE"],
      [{}, { tiltKnown: false }, "PHONE_TILT_UNKNOWN"],
      [{}, { rollDeg: 6 }, "BJ_CAMERA_ROLLED"],
    ])) {
      const q = go(r, o);
      expect(codes(q), code).toEqual([code]);
      expect(q.result.confidence).toBe("AMBER");
      const m = applyMeter({ ...q.result }, "medicine_ball_throw");
      expect(m.valid === true && m.confidence === "GREEN", code).toBe(false);
    }
  });
  it("what was not read is refused as technical, so no try is used, and nothing is guessed", () => {
    for (const [why, code] of Object.entries(NOT_READ)) {
      expect(throwResult({ ok: false, why }, O)).toEqual({ reject: code });
      expect(CATALOGUE[code].kind).toBe("reject");
      expect(REJECTION_CLASS[code]).toBe("technical");
    }
    expect(go({ cm: 40 }).reject).toBe("BALL_DISTANCE_NOT_REALISTIC");
  });
  it("the words under the picture give both distances", () => {
    const s = { cm: 712, releaseCm: 690.2, heightCm: 170, distCm: 1000, gravityPct: 1 };
    expect(throwSumLines(s, "en").join(" ")).toMatch(
      /heels to the first touch: 7\.12 m\. This is the score .*release: 6\.90 m/,
    );
    expect(throwSumLines({ ...s, releaseCm: null }, "hi")[1]).toMatch(/नहीं दिखी/);
  });
});

describe("the guide", () => {
  const S = { present: true, sideOn: true, x: 300, hand: 0.55, tall: 130, faces: -1 };
  /** @param {(t: number) => Partial<typeof S>} f @param {number} to */
  const play = (f, to) => {
    let g = newThrowGuide();
    const seen = /** @type {Array<[string, number]>} */ ([]);
    for (let t = 5000; t < 5000 + to; t += 50) {
      const r = stepThrow(g, { ...S, ...f(t - 5000) }, t, 170);
      if (r.phase !== g.phase) seen.push([r.phase, t - 5000]);
      g = r.state;
    }
    return { g, seen };
  };
  it("side-on, still, throw, let go, done", () => {
    const { g, seen } = play(t => ({ hand: t > 4000 && t < 4600 ? 0.3 : t >= 4600 ? 1.2 : 0.55 }), 10000);
    expect(seen.map(s => s[0])).toEqual(["ready", "throw", "fly", "done"]);
    expect(g.letGo).toBe(9600);
    expect(seen[3][1] - seen[2][1]).toBe(TG_FLY_MS);
  });
  it("raising the ball to the chest first is not the throw, and losing the athlete in the swing sends nobody back", () => {
    const { seen } = play(
      t => ({
        hand: t > 3500 && t < 4000 ? 0.8 : t > 4300 && t < 4600 ? 0.3 : t >= 5000 ? 1.2 : 0.55,
        present: !(t > 4600 && t < 5000),
      }),
      6000,
    );
    expect(seen.map(s => s[0])).toEqual(["ready", "throw", "fly"]);
    expect(seen[2][1]).toBe(5000);
  });
  it("moving about starts the stand again; no throw in time asks for the stand again", () => {
    expect(play(t => ({ x: 300 + (t % 1000) / 20 }), 6000).seen.map(s => s[0])).toEqual(["ready"]);
    const { seen } = play(() => ({}), 3000 + TG_THROW_MS);
    expect(seen.map(s => s[0])).toEqual(["ready", "throw", "ready"]);
  });
  it("hands that were never read over the head: the swing is noted, and the guide goes on", () => {
    const { g, seen } = play(
      t => ({ hand: t > 4000 && t < 4600 ? 0.85 : 0.55, present: !(t > 4600 && t < 5000) }),
      10000,
    );
    expect(seen.map(s => s[0])).toEqual(["ready", "throw", "done"]);
    expect(g.letGo).toBeNull();
    expect(g.swing).toEqual({ from: 9050, to: 9950 });
  });
  it("has words for every step in both languages", () => {
    for (const p of /** @type {const} */ (["side", "ready", "throw", "fly", "done"]))
      for (const l of ["en", "hi"]) {
        const w = throwWords(p, null, 1500, l);
        expect(w.title && w.sub && w.step).toBeTruthy();
      }
    expect(throwWords("ready", "still", 2000, "en")).toMatchObject({ tone: "fix", timer: "2.0" });
  });
});
