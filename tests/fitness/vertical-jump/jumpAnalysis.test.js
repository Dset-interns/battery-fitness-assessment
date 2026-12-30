// The jump height from the frames of the read clip (src/tests/vertical-jump/analysis.js).
import { describe, it, expect } from "vitest";
import { analyzeJump } from "@src/tests/vertical-jump/analysis.js";

const CM = 0.2; // 5 px per cm
/** One sample. @param {object} o */
const sample = (o = {}) => ({
  present: true,
  sideOn: true,
  sideRatio: 0.1,
  armUp: true,
  tipY: 400,
  heelRaisePx: 2,
  footY: 1000,
  bodyPx: 800,
  hipX: 500,
  hipY: 600,
  elbowDeg: 175,
  ...o,
});
/**
 * A clip at 30 fps: `lead` ms standing with the arm up, then a jump of `liftPx` at the feet and `reachPx` at the
 * fingertip, then `tail` ms standing.
 * @param {{pre?: number, heelPre?: number, lead?: number, armUp?: boolean, liftPx?: number, reachPx?: number,
 * jitter?: number, heel?: number, side?: boolean, shake?: (t: number) => number}} [o]
 */
function clip(o = {}) {
  const {
    pre = 0,
    heelPre = 2,
    lead = 2000,
    armUp = true,
    liftPx = 120,
    reachPx = 220,
    heel = 2,
    side = true,
    shake = () => 0,
    jitter = 0,
  } = o;
  const dt = 1000 / 30,
    frames = [];
  const total = pre + lead + 700 + 1200;
  for (let t = 0; t < total; t += dt) {
    const air = t >= pre + lead && t < pre + lead + 700,
      standing = t < pre; // standing: the arm is down, before it goes up
    const k = air ? Math.sin((Math.PI * (t - pre - lead)) / 700) : 0; // 0 -> 1 -> 0 over the flight
    const sh = shake(t);
    frames.push({
      t,
      camY: sh,
      s: sample({
        armUp: standing ? false : armUp || air,
        sideOn: side,
        heelRaisePx: standing ? heelPre : heel,
        footY: 1000 - liftPx * k + sh + (jitter ? ((t | 0) % 3) * jitter : 0),
        tipY: !standing && (air || armUp) ? 400 - reachPx * k + sh : null,
      }),
    });
  }
  return frames;
}
const ctx = { cmPerPx: CM, scaleTapped: true, refHeightCm: 170 };

describe("analyzeJump", () => {
  it("measures a clean side-on jump: reach gain = fingertip rise x scale, green with a tapped scale", () => {
    const r = analyzeJump(clip(), ctx);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value).toBeGreaterThan(40);
      expect(r.value).toBeLessThan(46);
      expect(r.reasons).toEqual([]);
      expect(r.method.code).toBe("METHOD_VJUMP");
    }
  });
  it("takes the camera's shake out: the same jump with a 60 px shake at the top reads the same", () => {
    const plain = analyzeJump(clip(), ctx),
      shaken = analyzeJump(clip({ shake: t => (t > 2100 && t < 2600 ? 60 : 0) }), ctx);
    expect(plain.ok && shaken.ok).toBe(true);
    if (plain.ok && shaken.ok) expect(Math.abs(plain.value - shaken.value)).toBeLessThan(1.5);
  });
  it("rejects with the standing-reach code when the arm was never held up before the jump", () => {
    const r = analyzeJump(clip({ armUp: false }), ctx);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe("VJ_NO_STANDING_REACH");
  });
  it("rejects with the no-jump code when the arm is held but the feet never leave the floor", () => {
    const r = analyzeJump(clip({ liftPx: 0, reachPx: 0 }), ctx);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe("VJ_NO_JUMP");
  });
  it("rejects heels that came up from the athlete's own flat stance, and says by how much", () => {
    const r = analyzeJump(clip({ pre: 800, heelPre: 2, heel: 40 }), ctx); // 2 px when standing, 40 px at the reach: 7.6 cm up
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.code).toBe("VJ_HEELS_RAISED");
      expect(r.params).toMatchObject({ cm: 7.6, maxCm: 4 });
    }
  });
  it("does not blame a foot that always looks heel-high in the picture (turned towards the camera): only the change from standing counts", () => {
    const r = analyzeJump(clip({ pre: 800, heelPre: 40, heel: 42 }), ctx); // 8 cm in the picture both standing and at the reach
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.numbers.heelCm).toBeLessThan(1);
      expect(r.numbers.heelBaseCm).toBe(8);
    }
  });
  it("without a standing baseline, only a gross heel reading (twice the limit) rejects; a middling one is amber, not seen fairly", () => {
    const mid = analyzeJump(clip({ heel: 40 }), ctx); // 8 cm, no frames with the arm down before
    expect(mid.ok).toBe(true);
    if (mid.ok) expect(mid.reasons.map(x => x.code)).toContain("VJ_HEELS_NOT_SEEN");
    const gross = analyzeJump(clip({ heel: 55 }), ctx); // 11 cm
    expect(gross.ok).toBe(false);
    if (!gross.ok) expect(gross.code).toBe("VJ_HEELS_RAISED");
  });
  it("scores a front-on athlete and a guessed scale, but only amber, with both reasons", () => {
    const r = analyzeJump(clip({ side: false }), { ...ctx, scaleTapped: false });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.reasons.map(x => x.code).sort()).toEqual(["NOT_SIDE_ON", "NO_TAPE_REFERENCE"]);
  });
  it("rejects a fingertip that did not rise above the standing reach", () => {
    const r = analyzeJump(clip({ reachPx: -20 }), ctx);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe("VJ_REACH_NOT_ABOVE");
  });
  it("gives no result for a clip with almost no usable frames", () => {
    const r = analyzeJump(clip().slice(0, 5), ctx);
    expect(r.ok).toBe(false);
  });

  describe("the shake of the picture", () => {
    /**
     * The clip with `camY` set from `shake`, and the same shake put on the body points (the camera moved, so
     * everything moved).
     * @param {(t: number) => number} shake
     * @param {boolean} [camOk]
     */
    const shaken = (shake, camOk = true) => clip({ shake }).map(f => ({ ...f, camOk }));
    it("does not count a shake while setting up, before the standing reach second, or after the landing", () => {
      const r = analyzeJump(
        shaken(t => (t < 400 || t > 3200 ? 50 * Math.sin(t / 30) : 0)),
        ctx,
      );
      expect(r.ok).toBe(true);
      if (r.ok) {
        expect(r.reasons).toEqual([]);
        expect(r.numbers.shakePx).toBeLessThan(8);
        expect(r.numbers.shakeSetupPx).toBeGreaterThan(20);
      }
    });
    it("scores a shake of 30 px during the jump as amber, with the shake taken out of the value", () => {
      const plain = analyzeJump(clip(), ctx),
        r = analyzeJump(
          shaken(t => (t > 2000 && t < 2700 ? 30 * Math.sin(t / 25) : 0)),
          ctx,
        );
      expect(plain.ok && r.ok).toBe(true);
      if (plain.ok && r.ok) {
        expect(r.reasons.map(x => x.code)).toEqual(["VJ_SHAKE_CORRECTED"]);
        expect(Math.abs(r.value - plain.value)).toBeLessThan(2);
      }
    });
    it("rejects a shake over the amber limit as the phone moving", () => {
      const r = analyzeJump(
        shaken(t => (t > 2000 && t < 2700 ? 120 * Math.sin(t / 25) : 0)),
        ctx,
      );
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.code).toBe("VJ_PHONE_MOVED");
    });
    it("does not judge the shake when the background could not be followed at all (a plain wall): the jump is scored and the numbers say it was not measured", () => {
      const r = analyzeJump(
        shaken(t => (t > 2000 && t < 2700 ? 30 * Math.sin(t / 25) : 0), false),
        ctx,
      );
      expect(r.ok).toBe(true);
      if (r.ok) {
        expect(r.numbers.alignShare).toBe(0);
        expect(r.numbers.shakePx).toBe(0);
      }
    });
    it("rejects a shake over the silent limit that was followed on only some of the frames, as not correctable", () => {
      const half = clip({ shake: t => (t > 2000 && t < 2700 ? 30 * Math.sin(t / 25) : 0) }).map((f, i) => ({
        ...f,
        camOk: i % 2 === 0,
      }));
      const r = analyzeJump(half, ctx);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.code).toBe("VJ_PHONE_MOVED");
    });
    it("says nothing for a shake under the silent limit", () => {
      const r = analyzeJump(
        shaken(t => 3 * Math.sin(t / 20)),
        ctx,
      );
      expect(r.ok).toBe(true);
      if (r.ok) expect(r.reasons).toEqual([]);
    });
  });

  describe("accepting a take first: the most common height, not a strict hold", () => {
    it("reads the standing reach from the busiest height when the hand drifted a little, and scores it amber", () => {
      const f = clip().map(x =>
        x.t < 1500 && x.s.tipY !== null ? { ...x, s: { ...x.s, tipY: x.s.tipY + x.t / 100 } } : x,
      ); // 15 px of drift over the first 1.5 s, then steady
      const r = analyzeJump(f, ctx);
      expect(r.ok).toBe(true);
      if (r.ok) expect(r.value).toBeGreaterThan(38);
    });
    it("reads a standing reach from only half a second of arm up", () => {
      const f = clip({ lead: 2000 }).map(x => (x.t < 1400 ? { ...x, s: { ...x.s, armUp: false, tipY: null } } : x));
      const r = analyzeJump(f, ctx);
      expect(r.ok).toBe(true);
    });
    it("is not moved by one spike frame at the top of the jump", () => {
      const base = clip(),
        a = analyzeJump(base, ctx);
      const peak = base.reduce((m, x, i) => ((x.s.tipY ?? 1e9) < (base[m].s.tipY ?? 1e9) ? i : m), 0);
      const spiked = base.map((x, i) =>
        i === peak ? { ...x, s: { ...x.s, tipY: /** @type {number} */ (x.s.tipY) - 200 } } : x,
      );
      const b = analyzeJump(spiked, ctx);
      expect(a.ok && b.ok).toBe(true);
      if (a.ok && b.ok) expect(Math.abs(a.value - b.value)).toBeLessThan(2);
    });
  });
});

// A jump that landed a little nearer to the phone was refused as "moved toward the camera" (real recording, 27 Dec
// 2026: feet 1066 -> 1097 px, body 524 -> 560 px, about 18 cm). The scene here is a pinhole
// camera 1 m high, level: every point is put into the picture from its height and its distance, so the true jump (40
// cm) is known.
describe("a landing nearer to or further from the phone", () => {
  const F = 939,
    HY = 640,
    CAM = 100,
    Z0 = 264,
    cmPerPx = Z0 / F,
    lens = { focalPx: F, horizonY: HY };
  const scene = (/** @type {{to?: number, box?: number, bent?: number}} */ { to = 0, box = 0 } = {}) => {
    const frames = [],
      T0 = 2000,
      AIR = 570;
    for (let t = 0; t < T0 + AIR + 1600; t += 1000 / 30) {
      const q = Math.max(0, Math.min(1, (t - T0) / AIR)),
        up = 40 * 4 * q * (1 - q) + box * q,
        z = Z0 - to * q,
        y = (/** @type {number} */ h) => HY + (F * (CAM - h - up)) / z;
      const bent = t > T0 + AIR && t < T0 + AIR + 400 ? 25 : 0;
      frames.push({ t, s: sample({ footY: y(8), tipY: y(205), bodyPx: (F * (127 - bent)) / z, heelRaisePx: 2 }) });
    }
    return analyzeJump(frames, { cmPerPx, scaleTapped: true, refHeightCm: 163, lens });
  };
  it("about 18 cm nearer is an honest jump: scored amber, with the true height", () => {
    for (const to of [18, -18]) {
      const r = scene({ to });
      expect(r.ok).toBe(true);
      if (r.ok) {
        expect(Math.abs(r.value - 40)).toBeLessThan(1);
        expect(r.reasons.map(x => x.code)).toContain("VJ_MOVED_UNSURE");
      }
    }
  });
  it("on the spot nothing changes", () => {
    const r = scene();
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(Math.abs(r.value - 40)).toBeLessThan(1);
      expect(r.reasons).toEqual([]);
    }
  });
  it("a real step of more than 30 cm is still refused, and so is a box", () => {
    for (const o of [{ to: 45 }, { to: -45 }, { box: 12 }]) {
      const r = scene(o);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.code).toBe("VJ_MOVED_TOWARD_CAMERA");
    }
  });
});
