// The broad jump from pictures (src/tests/shared/sidePicture.js), on drawn pictures with a known distance: a textured
// floor, two shoes as blocks on it, a phone of known height and tilt.
// No footage: every picture is computed here.
import { describe, it, expect } from "vitest";
import {
  athleteAt,
  feetOf,
  floorFromSide,
  jumpOnFloor,
  floorToPicture,
  tallOnFloor,
} from "@src/tests/shared/sidePicture.js";
import { matchPictures, back, toB } from "@src/tests/shared/matchPictures.js";
import { onFloor } from "@src/vision/ray.js";
import { FOOT_EDGE } from "@src/tests/shared/standingSize.js";

const W = 1280,
  H = 720,
  TALL = 160,
  F = { fPx: 900, w: W, h: H, camH: 100, pitch: (-6 * Math.PI) / 180, roll: 0 };
const noise = (/** @type {number} */ x, /** @type {number} */ y) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
/** a floor and wall with patches, so that places can be found again */
const room = (/** @type {number} */ x, /** @type {number} */ y) =>
  90 + 70 * noise(Math.floor(x / 14), Math.floor(y / 14));
/**
 * @param {{move?: {dx: number, dy: number}, feet: Array<{heelCm: number, toeCm: number, z: number}>, shadow?:
 *   boolean}} o  z: the middle of the foot, cm from the phone
 */
function draw({ move = { dx: 0, dy: 0 }, feet, shadow = false }) {
  const data = new Uint8ClampedArray(W * H * 4),
    put = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number[]} */ c) => {
      const i = 4 * (y * W + x);
      data[i] = c[0];
      data[i + 1] = c[1];
      data[i + 2] = c[2];
      data[i + 3] = 255;
    };
  const dark = shadow
    ? feet.map(f => ({
        a: floorToPicture({ x: Math.max(f.heelCm, f.toeCm) + 14, y: f.z }, F),
        b: floorToPicture({ x: Math.min(f.heelCm, f.toeCm), y: f.z }, F),
      }))
    : [];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let g = room(x - move.dx, y - move.dy);
      if (dark.some(d => x > d.b.x && x < d.a.x && Math.abs(y - d.a.y) < 6)) g *= 0.6;
      put(x, y, [g, g * 0.95, g * 0.9]);
    }
  const half = 0.027 * TALL,
    points = [];
  for (const f of [...feet].sort((a, b) => b.z - a.z)) {
    // the far foot first: the near one covers it
    const lo = floorToPicture({ x: f.heelCm, y: f.z }, F),
      hi = floorToPicture({ x: f.toeCm, y: f.z }, F),
      sole = floorToPicture({ x: f.heelCm, y: f.z - half }, F).y + move.dy,
      k = F.fPx / f.z,
      x0 = Math.min(lo.x, hi.x) + move.dx,
      x1 = Math.max(lo.x, hi.x) + move.dx,
      leg = lo.x + 0.35 * (hi.x - lo.x) + move.dx;
    for (let y = Math.round(sole - 7 * k); y < sole; y++)
      for (let x = Math.round(x0); x < x1; x++) put(x, y, [235, 60, 50]);
    for (let y = Math.round(sole - 50 * k); y < sole - 7 * k; y++)
      for (let x = Math.round(leg - 5 * k); x < leg + 5 * k; x++) put(x, y, [20, 30, 190]);
    points.push({
      heel: { x: lo.x + move.dx + 0.1 * (hi.x - lo.x), y: sole - 3 * k },
      toe: { x: hi.x + move.dx - 0.05 * (hi.x - lo.x), y: sole - 2 * k },
      shin: { x: leg, y: sole - 12 * k },
    });
  }
  return {
    pic: { data, w: W, h: H },
    points: [points[0].heel, points[1].heel, points[0].toe, points[1].toe],
    shins: points.map(p => p.shin),
  };
}
const px = (TALL * F.fPx) / 400,
  pair = (/** @type {number} */ heel, /** @type {number} */ dir, z = 400) => [
    { heelCm: heel, toeCm: heel + dir * 25, z },
    { heelCm: heel + dir * 2, toeCm: heel + dir * 27, z: z + 20 },
  ];
const read = (/** @type {ReturnType<typeof draw>} */ a, /** @type {ReturnType<typeof draw>} */ b) => {
  const box = (/** @type {ReturnType<typeof draw>} */ d) => {
    const xs = d.points.map(p => p.x);
    return { x0: Math.min(...xs) - 60, x1: Math.max(...xs) + 60, y0: 0, y1: H };
  };
  const m = matchPictures(a.pic, b.pic, [box(a), box(b)]);
  if (!m) return null;
  const inv = back(m),
    A = feetOf(athleteAt(a.pic, b.pic, m), a.points, a.shins, px),
    B = feetOf(athleteAt(b.pic, a.pic, inv), b.points, b.shins, px);
  if (!A || !B) return null;
  const t = (/** @type {any} */ p) => p && toB(p, inv);
  return {
    m,
    j: jumpOnFloor(
      A,
      {
        sole: t(B.sole),
        near: { heel: t(B.near.heel), toe: t(B.near.toe) },
        heels: B.heels.map(t),
        toes: B.toes.map(t),
      },
      F,
      TALL,
    ),
  };
};

describe("the floor", () => {
  it("a place on the floor goes to the picture and back, tilted and leaning too", () => {
    for (const [p, r] of [
      [0, 0],
      [-10, 2],
      [6, -3],
    ]) {
      const f = { ...F, pitch: (p * Math.PI) / 180, roll: (r * Math.PI) / 180 },
        q = onFloor(floorToPicture({ x: -120, y: 380 }, f), f);
      expect(q?.x).toBeCloseTo(-120, 6);
      expect(q?.z).toBeCloseTo(380, 6);
    }
  });
  it("the phone's height comes from the athlete's height, and the same athlete is as tall elsewhere on the floor", () => {
    const at = (/** @type {number} */ x, /** @type {number} */ z) => {
      const near = z - FOOT_EDGE * TALL,
        sole = floorToPicture({ x, y: near }, F),
        cp = Math.cos(F.pitch),
        sp = Math.sin(F.pitch),
        up = TALL - F.camH,
        ahead = z * cp + up * sp;
      return { sole, head: { x: W / 2 + (F.fPx * x) / ahead, y: H / 2 - (F.fPx * (up * cp - z * sp)) / ahead } };
    };
    const a = at(-90, 400),
      f = floorFromSide({ heightCm: TALL, ...a, pitchUpDeg: -6, rollDeg: 0, fPx: F.fPx, w: W, h: H });
    expect(f?.camH).toBeCloseTo(F.camH, 3);
    const b = at(80, 370);
    expect(tallOnFloor(b.head, b.sole, F, TALL)).toBeCloseTo(TALL, 3);
    expect(floorFromSide({ heightCm: TALL, ...a, pitchUpDeg: NaN, rollDeg: 0, fPx: F.fPx, w: W, h: H })).toBeNull();
  });
});

describe("the jump between two pictures", () => {
  it("150 cm to the right and to the left: from the front toe to the rear heel, within 1.5 cm", () => {
    for (const d of [1, -1]) {
      const r = read(draw({ feet: pair(-100 * d, d) }), draw({ feet: pair(-100 * d + d * 177, d) }));
      expect(Math.abs(/** @type {number} */ (r?.j?.cm) - 150)).toBeLessThan(1.5);
      expect(Math.abs(/** @type {number} */ (r?.j?.footFrom) - /** @type {number} */ (r?.j?.footTo))).toBeLessThan(3);
    }
  });
  it("a phone that moved by 9 and 5 px between the pictures changes nothing", () => {
    const r = read(draw({ feet: pair(-100, 1) }), draw({ feet: pair(77, 1), move: { dx: 9, dy: 5 } }));
    expect(r?.m.x).toBeCloseTo(9, 0);
    expect(r?.m.y).toBeCloseTo(5, 0);
    expect(Math.abs(/** @type {number} */ (r?.j?.cm) - 150)).toBeLessThan(1.5);
  });
  it("a shadow on the floor in front of the toes is not the foot", () => {
    const r = read(draw({ feet: pair(-100, 1), shadow: true }), draw({ feet: pair(77, 1) }));
    expect(Math.abs(/** @type {number} */ (r?.j?.cm) - 150)).toBeLessThan(1.5);
  });
  it("one foot landing 20 cm further back is the one that counts", () => {
    const feet = pair(77, 1);
    feet[1] = { ...feet[1], heelCm: 57, toeCm: 82 };
    expect(
      Math.abs(/** @type {number} */ (read(draw({ feet: pair(-100, 1) }), draw({ feet }))?.j?.cm) - 130),
    ).toBeLessThan(2);
  });
  it("a landing 40 cm nearer to the phone: the way over the floor counts, not the px", () => {
    const r = read(draw({ feet: pair(-100, 1) }), draw({ feet: pair(77, 1, 360) })),
      c = r?.j?.cm;
    expect(r?.j?.nearerCm).toBeGreaterThan(35);
    expect(c).toBeGreaterThan(145);
    expect(c).toBeLessThan(156);
  });
  it("a room without any detail, or another room, is not guessed at", () => {
    const flat = { data: new Uint8ClampedArray(W * H * 4).fill(120), w: W, h: H };
    expect(matchPictures(flat, flat, [])).toBeNull();
    const other = draw({ feet: pair(-100, 1), move: { dx: 300, dy: 140 } });
    expect(matchPictures(draw({ feet: pair(-100, 1) }).pic, other.pic, [])).toBeNull();
  });
  it("feet that point at the phone give nothing", () => {
    const p = { x: 600, y: 600 };
    expect(feetOf(() => true, [p, p, p, p], [p], px)).toBeNull();
  });
  it("28 Dec 2026, attempt 3: an edge far behind the near shoe is not the other foot", () => {
    const f = { pitch: 0, roll: 0, fPx: 872, w: 1280, h: 720, camH: 80 },
      foot = (/** @type {number} */ x) => ({
        sole: { x, y: 610 },
        near: { heel: { x: x - 40, y: 608 }, toe: { x: x + 40, y: 608 } },
        heels: [{ x: x - 40, y: 608 }],
        toes: [{ x: x + 40, y: 608 }],
      });
    const plain = jumpOnFloor(foot(500), foot(800), f, 150),
      wrong = jumpOnFloor({ ...foot(500), toes: [...foot(500).toes, { x: 560, y: 572 }] }, foot(800), f, 150);
    expect(plain).not.toBeNull();
    expect(wrong?.cm).toBe(plain?.cm);
  });
});
