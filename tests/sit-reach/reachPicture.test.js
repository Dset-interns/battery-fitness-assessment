// Sit and reach from pictures, the phone in front of the feet: a drawn floor, two feet and two hands through a
// pinhole camera (no footage). The expected reach is where the hand was drawn.
import { describe, it, expect } from "vitest";
import { floorFrom, onFloor, pxPerCm } from "@src/vision/ray.js";
import {
  feetBox,
  reachCm,
  heelsIn,
  steadyHeels,
  tipIn,
  shiftOf,
  TOES_AHEAD,
} from "@src/tests/sit-reach/handAndHeels.js";
import { newSkin } from "@src/tests/sit-reach/skin.js";
import { scoreReachPicture, PICTURE_GAP_WIDE_CM, PICTURE_GAP_FOUL_CM } from "@src/tests/sit-reach/pictureResult.js";
import { sitReachRules } from "@src/protocol/sitReach.js";

const W = 1080,
  H = 1920,
  F = 1409,
  R = Math.PI / 180,
  CAM = 95,
  HEEL = 215,
  TALL = 153,
  SOLE = [120, 84, 70],
  HAND = [140, 96, 80],
  DARK = [12, 11, 11];
/**
 * @typedef {{past?: number|null, other?: number, z?: number, pitch?: number, gap?: number, turn?: number, dx?:
 *   number, line?: boolean, shine?: boolean|"brown"|"brown-left", shorts?: number|null}} Scene  shorts: bare shins,
 *   this far beside their place (cm)
 */
/**
 * A place in the room to the picture: right of the phone, over the floor, ahead (cm).
 * @param {number} x
 * @param {number} up
 * @param {number} z
 * @param {number} pitch
 */
const see = (x, up, z, pitch) => {
  const a = pitch * R,
    dy = up - CAM,
    d = z * Math.cos(a) + dy * Math.sin(a),
    v = dy * Math.cos(a) - z * Math.sin(a);
  return { x: W / 2 + (F * x) / d, y: H / 2 - (F * v) / d };
};
const empty = (dx = 0) => {
  const p = new Uint8ClampedArray(W * H * 4).fill(255);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const q = Math.imul(((x - dx + 64) >> 3) * 73 + ((y + 64) >> 3) * 179, 2654435761) >>> 28,
        v = 70 + q * 6,
        i = 4 * (y * W + x);
      p[i] = p[i + 1] = p[i + 2] = v;
    }
  return { data: p, w: W, h: H };
};
/** @param {ReturnType<typeof empty>} pic @param {Array<{x: number, y: number}>} poly @param {number[]} col */
const fill = (pic, poly, col) => {
  const ys = poly.map(p => p.y);
  for (let y = Math.max(0, Math.ceil(Math.min(...ys))); y <= Math.min(H - 1, Math.max(...ys)); y++) {
    const xs = poly
      .flatMap((a, i) => {
        const b = poly[(i + 1) % poly.length];
        return a.y <= y !== b.y <= y ? [a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x)] : [];
      })
      .sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2)
      for (let x = Math.max(0, Math.ceil(xs[k])); x <= Math.min(W - 1, xs[k + 1]); x++)
        for (let c = 0; c < 3; c++) pic.data[4 * (y * W + x) + c] = col[c];
  }
};
/** The heels in the room. @param {Scene} o */
const heelAt = ({ z = HEEL, gap = 30, turn = 0 }) =>
  [-1, 1].map(s => ({ x: ((s * gap) / 2) * Math.cos(turn * R), z: z + ((s * gap) / 2) * Math.sin(turn * R) }));
/**
 * Soles to the phone, dark legs behind them, hands from the lap to `past` cm beyond the heels (`other`: the left
 * hand). null: the hands on the thighs.
 * @param {Scene} o
 */
const scene = o => {
  const {
      past = null,
      other = past ?? 0,
      z = HEEL,
      pitch = 3,
      dx = 0,
      turn = 0,
      line = true,
      shine = false,
      shorts = null,
    } = o,
    pic = empty(dx),
    at = (/** @type {number} */ x, /** @type {number} */ up, /** @type {number} */ d) => {
      const p = see(x, up, d, pitch);
      return { x: p.x + dx, y: p.y };
    };
  const slab = (
    /** @type {number} */ x,
    /** @type {number} */ d,
    /** @type {number} */ half,
    /** @type {number} */ from,
    /** @type {number} */ to,
    /** @type {number[]} */ col,
  ) => fill(pic, [at(x - half, from, d), at(x + half, from, d), at(x + half, to, d), at(x - half, to, d)], col);
  const heels = heelAt({ ...o, z });
  for (const h of heels)
    fill(
      pic,
      [
        at(h.x - 5, 0, h.z + 5),
        at(h.x + 5, 0, h.z + 5),
        at(h.x * 0.3 + 8, 14, h.z + 70),
        at(h.x * 0.3 - 8, 14, h.z + 70),
      ],
      DARK,
    );
  if (shorts !== null)
    for (const h of heels) {
      const q = h.x * 0.55 + shorts;
      fill(
        pic,
        [
          at(h.x * 0.8 + shorts - 4, 3, h.z + 6),
          at(h.x * 0.8 + shorts + 4, 3, h.z + 6),
          at(q + 5, 16, h.z + 45),
          at(q - 5, 16, h.z + 45),
        ],
        HAND,
      );
    }
  const hands = () => {
    for (const s of [-1, 1]) {
      const x = s * 4.5,
        d = past === null ? z + 45 : z - (s < 0 ? other : past) * Math.cos(turn * R),
        up = past === null ? 16 : 0;
      if (past === null) slab(s * 12, d, 4, up, up + 8, HAND);
      else
        fill(
          pic,
          [
            at(x - 3.5, 0, d),
            at(x + 3.5, 0, d),
            at(x + 3.5, 6, d + 14),
            at(x + 3, 22, d + 40),
            at(x - 3, 22, d + 40),
            at(x - 3.5, 6, d + 14),
          ],
          HAND,
        );
    }
  };
  const feet = () => {
    for (const h of heels) {
      if (shine && (shine !== "brown-left" || h.x < 0))
        slab(h.x, h.z, 3, shine === true ? -14 : -6.5, 0, shine === true ? [66, 58, 54] : [32, 26, 20]);
      slab(h.x, h.z, 3, 0, 9, SOLE);
      fill(pic, [at(h.x - 3, 8, h.z), at(h.x + 3, 8, h.z), at(h.x + 5, 23, h.z), at(h.x - 5, 23, h.z)], SOLE);
      if (line) slab(h.x, h.z, 3, -0.6, 0.4, DARK);
    }
  };
  if ((past ?? 0) > 0) {
    feet();
    hands();
  } else {
    hands();
    feet();
  }
  return pic;
};
/** @param {Scene} o */
const read = o => {
  const pitch = o.pitch ?? 3,
    floor = /** @type {any} */ (
      floorFrom({
        heightCm: TALL,
        head: see(0, TALL, 250 + TOES_AHEAD * TALL, pitch),
        toes: see(0, 0, 250, pitch),
        pitchUpDeg: pitch,
        rollDeg: 0,
        fPx: F,
        w: W,
        h: H,
      })
    ),
    stand = empty(),
    sit = scene({ ...o, past: null, dx: 0, shorts: o.shorts === undefined || o.shorts === null ? null : 0 }),
    now = scene(o);
  const [a, b] = heelAt(o),
    ankles = /** @type {[any, any]} */ ([see(a.x + 1, 9, a.z + 8, pitch), see(b.x - 1, 9, b.z + 8, pitch)]),
    k = /** @type {number} */ (pxPerCm(ankles[0], floor)),
    area = feetBox(ankles[0], ankles[1], k);
  const s = shiftOf(stand, now, { x0: 250, y0: 900, x1: 850, y1: 1900 }),
    sat = newSkin(sit, stand, area),
    was = heelsIn(sit, sat, ankles, floor),
    skin = newSkin(now, stand, area, s),
    by = (/** @type {any} */ p, /** @type {number} */ n) => ({ x: p.x + n * s.x, y: p.y + n * s.y });
  const h = was && heelsIn(now, skin, [by(was.left, 1), by(was.right, 1)], floor, true),
    t = h && was && tipIn(skin, sat, was, s, h, floor),
    put = (/** @type {any} */ q) =>
      h && reachCm({ left: by(h.left, -1), right: by(h.right, -1), tip: by(q, -1) }, floor);
  return { floor, was, h, t, s, r: t && put(t.tip), sides: t ? t.sides.map(q => put(q)?.cm ?? NaN) : [] };
};
const off = (/** @type {Scene} */ o) => Math.abs((read(o).r?.cm ?? NaN) - (o.past ?? NaN));

/**
 * One px along the reach is 0.55 cm here and two points are read, each to a whole px: about 1 cm; with the
 * drawing's own rounding 1.5. The handbook target is 2 cm.
 */
const NEAR = 1.5;
describe("the reach from three pictures", () => {
  it("the phone's height comes from the standing person", () => {
    expect(read({ past: 0 }).floor.camH).toBeCloseTo(CAM, 1);
  });
  it.each([-26, -15, -8, -3, 0, 3, 8, 15, 27])(
    "every place of the scale from -3 to 50 cm is read within 1.5 cm, the heels 30 cm apart: nothing is hidden (%i)",
    past => {
      expect(off({ past })).toBeLessThan(NEAR);
      expect(Math.abs((read({ past }).r?.gapCm ?? NaN) - 30)).toBeLessThan(1.5);
    },
    30000,
  );
  it("sitting 30 cm nearer to the phone than one stood, or farther, changes nothing", () => {
    for (const z of [185, 245]) expect(off({ past: -10, z }), `${z}`).toBeLessThan(NEAR);
  });
  it("a phone that leans up or down", () => {
    for (const pitch of [-6, 0, 6]) expect(off({ past: 5, pitch }), `${pitch}`).toBeLessThan(NEAR);
  });
  it("a phone that moved a few pixels is put back", () => {
    const q = read({ past: -10, dx: 5 });
    expect(q.s.x).toBe(5);
    expect(Math.abs((q.r?.cm ?? NaN) + 10)).toBeLessThan(1);
  });
  it("a shiny floor that mirrors the soles does not pull the heels towards the phone", () => {
    expect(off({ past: 0, shine: true })).toBeLessThan(1);
  });
  it("a mirror image as brown as skin (attempt of 27 Dec 2026, 23:43: read 17.3 for a true 23) does not pull a heel either, on one side or on both", () => {
    for (const shine of /** @type {const} */ (["brown", "brown-left"]))
      for (const past of [-10, 0, 10]) expect(off({ past, shine }), `${shine} ${past}`).toBeLessThan(NEAR);
  });
  it("a sole in the shade that is not skin-coloured down to its end in single pictures (28 Dec 2026: perfect holds came out amber): every picture gets the heels where they are, and feet that moved are still seen", () => {
    const good = read({ past: -10 }),
      f = good.floor,
      h = /** @type {any} */ (good.h),
      k = /** @type {number} */ (pxPerCm(h.left, f)),
      shift = { x: 0, y: 0 },
      bad = { left: { x: h.left.x - 9, y: h.left.y - Math.round(6 * k) }, right: h.right },
      pic = scene({ past: -10 }),
      dy = Math.round(3 * k);
    const pics = [good.was, h, bad, h, bad, null].map(heels => ({ pic, heels: /** @type {any} */ (heels), shift })),
      all = steadyHeels(pics, f);
    for (const q of all) {
      expect(Math.abs((q?.left.y ?? NaN) - h.left.y)).toBeLessThanOrEqual(1);
      expect(Math.abs((q?.right.y ?? NaN) - h.right.y)).toBeLessThanOrEqual(1);
    }
    const early = scene({ past: null, z: HEEL + 7 }),
      e = heelAt({ z: HEEL + 7 }).map(p => see(p.x, 0, p.z, 3)),
      moved = steadyHeels([{ pic: early, heels: { left: e[0], right: e[1] }, shift }, ...pics.slice(1)], f)[0];
    expect(moved ? h.left.y - moved.left.y : NaN).toBeGreaterThan(dy / 2);
    expect(Math.abs((moved?.left.y ?? NaN) - e[0].y)).toBeLessThanOrEqual(3);
    expect(steadyHeels([{ pic, heels: null, shift }], f)).toEqual([null]);
  });
  it("a foot that slid 5 cm sideways after sitting has not left its line (28 Dec 2026: feet moved 11.6 cm was said)", () => {
    const good = read({ past: -10 }),
      f = good.floor,
      h = /** @type {any} */ (good.h),
      k = /** @type {number} */ (pxPerCm(h.left, f)),
      shift = { x: 0, y: 0 },
      pic = scene({ past: -10 }),
      wide = scene({ past: null, gap: 40 }),
      [a, b] = heelAt({ gap: 40 }).map(p => see(p.x, 0, p.z, 3));
    const sat = steadyHeels(
      [{ pic: wide, heels: { left: a, right: b }, shift }, ...[1, 2, 3].map(() => ({ pic, heels: h, shift }))],
      f,
    )[0];
    for (const side of /** @type {const} */ (["left", "right"])) {
      expect(Math.abs((sat?.[side].y ?? NaN) - h[side].y)).toBeLessThan(k);
    }
  });
  it("a camera that got a third darker is not a phone that moved", () => {
    const a = empty(),
      b = empty(4);
    for (let i = 0; i < b.data.length; i++) if (i % 4 !== 3) b.data[i] = b.data[i] * 0.66;
    const s = shiftOf(a, b, { x0: 0, y0: 0, x1: 0, y1: 0 }, 6);
    expect([s.x, s.y]).toEqual([4, 0]);
    expect(s.left, "the light is taken out: under a third of the limit of 30").toBeLessThan(10);
  });
  // one reading in each test: nine in one took as long as the time limit while the coverage is measured
  for (const shorts of [0, 1.5])
    for (const past of [-22, -10, 0, 8])
      it(`bare shins (28 Dec 2026: four attempts in shorts refused) are not hands, also when the legs move 1.5 cm (legs ${shorts}, reach ${past})`, () => {
        expect(off({ past, shorts }), `${shorts} ${past}`).toBeLessThan(NEAR);
      });
  it("bare shins that move while the hands are still on the thighs are not hands", () => {
    expect(read({ past: null, shorts: 1.5 }).t, "hands still on the thighs").toBeNull();
  });
  it("no dark line at the heel: the end of the skin is used", () => {
    expect(off({ past: 0, line: false })).toBeLessThan(1.5);
  });
  it("feet a little turned: the line through both heels is used", () => {
    expect(Math.abs(read({ past: 0, turn: 12 }).r?.cm ?? NaN)).toBeLessThan(1.5);
  });
  it("one hand 8 cm ahead of the other is seen", () => {
    const q = read({ past: 0, other: -8 });
    expect(Math.abs(Math.abs(q.sides[0] - q.sides[1]) - 8)).toBeLessThan(1.5);
  });
  it("hands on the thighs: no fingertip", () => {
    const q = read({ past: null });
    expect(q.h).not.toBeNull();
    expect(q.t).toBeNull();
  });
  it("no feet in the picture: no heels", () => {
    const f = read({ past: 0 }).floor,
      e = empty();
    expect(
      heelsIn(
        e,
        newSkin(e, e, { x0: 200, y0: 1300, x1: 900, y1: 1800 }),
        [
          { x: 430, y: 1600 },
          { x: 640, y: 1600 },
        ],
        f,
      ),
    ).toBeNull();
  });
  it("the floor: over the horizon there is none; without a height or a tilt there is no size", () => {
    const f = read({ past: 0 }).floor;
    expect(onFloor({ x: 540, y: 200 }, f)).toBeNull();
    const o = {
      heightCm: 153,
      head: { x: 540, y: 700 },
      toes: { x: 540, y: 1500 },
      pitchUpDeg: 0,
      rollDeg: 0,
      fPx: F,
      w: W,
      h: H,
    };
    expect(floorFrom({ ...o, heightCm: 0 })).toBeNull();
    expect(floorFrom({ ...o, pitchUpDeg: NaN })).toBeNull();
    expect(floorFrom({ ...o, toes: { x: 540, y: 600 } })).toBeNull();
  });
});

describe("its score", () => {
  const ctx = { rules: sitReachRules(), heightMeasured: true, tiltKnown: true, setupConfirmed: true, holdMs: 2000 },
    pic = {
      ok: /** @type {const} */ (true),
      cm: -14.2,
      spreadCm: 0.4,
      gapCm: 34,
      unevenCm: 0.5,
      feetMovedCm: 0.5,
      seen: 5,
      of: 5,
    };
  const codes = (/** @type {any} */ r) => (r.reject ? r.reject.code : r.reasons.map((/** @type {any} */ x) => x.code));
  it("the heel line is 23", () => {
    expect(scoreReachPicture(pic, ctx)).toMatchObject({ value: 8.8, confidence: "GREEN", reasons: [] });
  });
  it("what was not checked or not certain makes it amber, with the reason", () => {
    expect(codes(scoreReachPicture(pic, { ...ctx, heightMeasured: false }))).toEqual(["SITREACH_NO_REFERENCE"]);
    expect(codes(scoreReachPicture(pic, { ...ctx, tiltKnown: false }))).toEqual(["PHONE_TILT_UNKNOWN"]);
    expect(codes(scoreReachPicture(pic, { ...ctx, setupConfirmed: false }))).toEqual(["SITREACH_NOT_WATCHED"]);
    expect(codes(scoreReachPicture({ ...pic, feetMovedCm: 6 }, ctx))).toEqual(["SITREACH_FEET_MOVED"]);
    expect(codes(scoreReachPicture({ ...pic, unevenCm: 5 }, ctx))).toEqual(["SITREACH_HANDS_UNEVEN"]);
    expect(codes(scoreReachPicture({ ...pic, spreadCm: 3 }, ctx))).toEqual(["SITREACH_PICTURES_DIFFER"]);
    expect(codes(scoreReachPicture({ ...pic, gapCm: PICTURE_GAP_WIDE_CM + 1 }, ctx))).toEqual(["SITREACH_HEELS_WIDE"]);
  });
  it("past the ends of the scale: capped at 53, kept under 0, both amber", () => {
    expect(scoreReachPicture({ ...pic, cm: 34 }, ctx)).toMatchObject({ value: 53, confidence: "AMBER" });
    expect(codes(scoreReachPicture({ ...pic, cm: -26 }, ctx))).toEqual(["SITREACH_BELOW_TAPE_START"]);
  });
  it("very wide feet and a picture that was not read are refused", () => {
    expect(codes(scoreReachPicture({ ...pic, gapCm: PICTURE_GAP_FOUL_CM + 1 }, ctx))).toBe("SITREACH_HEELS_TOO_WIDE");
    for (const [why, code] of /** @type {const} */ ([
      ["size", "SITREACH_STAND_NOT_READ"],
      ["sit", "SITREACH_SIT_NOT_READ"],
      ["heels", "SITREACH_HEELS_NOT_READ"],
      ["hand", "SITREACH_HAND_NOT_READ"],
      ["turned", "SITREACH_TURNED"],
      ["moved", "SITREACH_PHONE_MOVED"],
    ]))
      expect(codes(scoreReachPicture({ ok: false, why }, ctx))).toBe(code);
  });
});
