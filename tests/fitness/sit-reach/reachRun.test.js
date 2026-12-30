// The live guide of sit and reach: stand, sit, reach. Made-up looks, no camera.
import { describe, it, expect } from "vitest";
import {
  newGuide,
  stepGuide,
  postureOf,
  placeOf,
  guideWords,
  STILL_SHARE,
  UNSEEN_MS,
  liveFloor,
  heelsApart,
  heelsOk,
  believed,
} from "@src/tests/sit-reach/guide.js";

/**
 * @param {ReturnType<typeof newGuide>} g
 * @param {number} from
 * @param {number} ms
 * @param {any} posture
 * @param {number} [share]
 */
const go = (g, from, ms, posture, share = 0) => {
  let shots = 0,
    t = from;
  for (; t < from + ms; t += 200) {
    const r = stepGuide(g, { now: t, share, posture });
    g = r.g;
    if (r.shot) shots++;
    if (r.changed) {
      t += 200;
      break;
    }
  }
  return { g, shots, t };
};
describe("the guide", () => {
  it("stand, sit, reach, each after 2 s of stillness, with pictures kept", () => {
    let a = go(newGuide(false), 0, 9000, "up");
    expect(a.g.phase).toBe("sit");
    expect(a.shots).toBeGreaterThan(3);
    a = go(a.g, a.t, 2000, "up", 0.1);
    expect(a.g.phase).toBe("sit");
    a = go(a.g, a.t, 9000, "sit");
    expect(a.g.phase).toBe("reach");
    a = go(a.g, a.t, 2000, "reach", 0.05);
    a = go(a.g, a.t, 9000, "reach");
    expect(a.g.phase).toBe("done");
    expect(a.shots).toBeGreaterThan(3);
  });
  it("moving never ends a step, and a still person in the wrong position does not either", () => {
    expect(go(newGuide(false), 0, 30000, "up", STILL_SHARE * 2).g.phase).toBe("stand");
    expect(go(newGuide(false), 0, 30000, "sit").g.phase).toBe("stand");
    expect(go(newGuide(true), 0, 30000, "up", 0).g.phase).toBe("sit");
  });
  it("the model not seeing a still person holds nobody up for long", () => {
    const a = go(newGuide(false), 0, 30000, null);
    expect(a.g.phase).toBe("sit");
    expect(a.t).toBeGreaterThan(UNSEEN_MS);
  });
  it("the next attempt starts seated", () => {
    expect(newGuide(true).phase).toBe("sit");
  });
  const body = (
    /** @type {{nose?: number, hips?: number, ankles?: number, wrists?: number, toes?: number, seen?: number}} */ o,
  ) => {
    const a = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: o.seen ?? 1 })),
      set = (/** @type {number} */ i, /** @type {number} */ x, /** @type {number} */ y) => {
        a[i] = { x, y, visibility: o.seen ?? 1 };
      };
    set(0, 0.5, o.nose ?? 0.4);
    set(11, 0.57, 0.48);
    set(12, 0.43, 0.48);
    for (const n of [23, 24]) set(n, 0.5, o.hips ?? 0.6);
    set(15, 0.5 + (o.wrists ?? 0.14) / 2, 0.6);
    set(16, 0.5 - (o.wrists ?? 0.14) / 2, 0.6);
    for (const n of [27, 28]) set(n, 0.5, o.ankles ?? 0.76);
    for (const n of [31, 32]) set(n, 0.5, o.toes ?? 0.78);
    return a;
  };
  it("positions, facing the phone", () => {
    expect(postureOf(body({}), 1080, 1920)).toBe("up");
    expect(postureOf(body({ nose: 0.55, hips: 0.72, ankles: 0.76 }), 1080, 1920)).toBe("sit");
    expect(postureOf(body({ nose: 0.55, hips: 0.72, ankles: 0.76, wrists: 0.05 }), 1080, 1920)).toBe("reach");
    expect(postureOf(body({ nose: 0.68, hips: 0.72, ankles: 0.78 }), 1080, 1920)).toBe("reach");
    expect(postureOf(null, 1080, 1920)).toBeNull();
    expect(postureOf(body({ seen: 0.1 }), 1080, 1920)).toBeNull();
  });
  it("before the recording: nobody, feet cut off, not standing, well placed", () => {
    expect(placeOf(null, 1080, 1920)).toBe("none");
    expect(placeOf(body({ toes: 1 }), 1080, 1920)).toBe("feet");
    expect(placeOf(body({ nose: 0.6, hips: 0.72 }), 1080, 1920)).toBe("stand");
    expect(placeOf(body({}), 1080, 1920)).toBe("ok");
  });
  it("the count shows 3, 2, 1 (user, 28 Dec 2026: 3 was never seen)", () => {
    let g = newGuide(false);
    const seen = /** @type {string[]} */ ([]);
    for (let t = 0; t < 9000 && g.phase === "stand"; t += 200) {
      const r = stepGuide(g, { now: t, share: 0, posture: "up" });
      g = r.g;
      const w = guideWords("en", "stand", r.changed ? null : r.leftMs, null).timer;
      if (w) seen.push(w);
    }
    expect([...new Set(seen)]).toEqual(["3", "2", "1"]);
    for (const n of ["3", "2", "1"]) expect(seen.filter(x => x === n).length, n).toBe(5);
  });
  it("hands on the thighs never count as the reach, however long", () => {
    const g = { ...newGuide(true), phase: /** @type {const} */ ("reach"), moved: true };
    expect(go(g, 0, 60000, "sit").g.phase).toBe("reach");
    expect(go(g, 0, 60000, null).g.phase, "not seen by the model: goes on").toBe("done");
  });
  it("the words count down", () => {
    expect(guideWords("en", "reach", 1500, null)).toMatchObject({
      step: "3/3",
      title: "Hold still",
      timer: "2",
      tone: "go",
    });
    expect(guideWords("en", "sit", null, "position").title).toMatch(/hands on thighs/);
  });
  it("sitting: the count does not start until the heels are about 30 cm apart, however long it takes (user, 28 Dec 2026), and it says which way", () => {
    const at = (/** @type {number} */ now, /** @type {any} */ heels) =>
        stepGuide({ ...newGuide(true), since: 0, moved: true }, { now, share: 0, posture: "sit", heels }),
      q = (/** @type {number} */ cm) => ({ cm, ok: heelsOk(cm) });
    expect(at(3000, q(42)).hint).toBe("together");
    expect(at(3000, q(18)).hint).toBe("apart");
    for (const now of [3000, 12000, 60000]) expect(at(now, q(42)).leftMs).toBeNull();
    expect(at(3000, q(31)).leftMs).not.toBeNull();
    expect(at(3000, "wait").leftMs, "not seen yet: no count").toBeNull();
    expect(at(UNSEEN_MS, "wait").leftMs, "a model that never sees the heels holds nobody up").not.toBeNull();
    expect(at(3000, null).leftMs, "no size, so no distance").not.toBeNull();
    expect(guideWords("en", "sit", null, "together").sub).toMatch(/closer together/);
    expect([24, 25, 35, 36].map(c => heelsOk(c))).toEqual([false, true, true, false]);
    expect(
      [22, 23, 37, 38].map(c => heelsOk(c, true)),
      "once right, a little more is let through",
    ).toEqual([false, true, true, false]);
  });
  it("the live distance between the heels, from a drawn person of known size", () => {
    const w = 720,
      h = 1280,
      fPx = 905,
      cam = 95,
      tall = 150,
      z = 250,
      lm = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 1 })),
      put = (/** @type {number} */ i, /** @type {number} */ x, /** @type {number} */ up, /** @type {number} */ d) => {
        lm[i] = { x: (w / 2 + (fPx * x) / d) / w, y: (h / 2 + (fPx * (cam - up)) / d) / h, visibility: 1 };
      };
    put(0, 0, tall * 0.9, z);
    put(31, -8, 0, z - tall * 0.09);
    put(32, 8, 0, z - tall * 0.09);
    const f = liveFloor(lm, { heightCm: tall, fPx, tilt: { pitchUp: 0, roll: 0 }, w, h });
    if (!f) throw new Error("no floor");
    expect(f.camH).toBeCloseTo(cam, 0);
    for (const gap of [20, 30, 45]) {
      put(29, -gap / 2, 0, 200);
      put(30, gap / 2, 0, 200);
      expect(heelsApart(lm, f)).toBeCloseTo(gap, 0);
    }
  });
  it("somebody folded over the legs is not taken for standing: the head is far under where it was (27 Dec 2026, a hold that never ended)", () => {
    const up = { nose: 512, ankles: 932 }; // px, the standing picture of that attempt
    expect(believed("up", "reach", 890, up)).toBe("reach");
    expect(believed("up", "sit", 767, up)).toBeNull();
    expect(believed("up", "reach", 530, up)).toBe("up");
    expect(believed("up", "stand", 890, up)).toBe("up");
    expect(believed("up", "reach", 890, null)).toBe("up");
    expect(believed("sit", "reach", 767, up)).toBe("sit");
    expect(believed(null, "reach", null, up)).toBeNull();
  });
});
