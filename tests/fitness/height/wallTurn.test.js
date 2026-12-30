// The phone's turn to one side, from the level edges of the room (src/tests/height/wallTurn.js). Made-up rooms:
// points on a wall seen by a turned, leaning camera.
import { describe, it, expect } from "vitest";
import { wallTurn, turnCm, TURN_END_MIN } from "@src/tests/height/wallTurn.js";
import { focalPx } from "@src/vision/sheet/levelScale.js";

const W = 720,
  H = 1280,
  f = focalPx(W, H),
  D = 260;
/**
 * A point of the wall (cm: right of and above the camera's foot point) in the picture.
 * @param {number} X
 * @param {number} Y
 * @param {number} deg  turn, + : the wall is nearer at the right
 * @param {number} lean degrees
 */
function see(X, Y, deg, lean = 0) {
  const a = (deg * Math.PI) / 180,
    x = X * Math.cos(a) + D * Math.sin(a),
    z = D * Math.cos(a) - X * Math.sin(a),
    u = (f * x) / z,
    v = (-f * Y) / z,
    r = (lean * Math.PI) / 180;
  return { x: W / 2 + u * Math.cos(r) - v * Math.sin(r), y: H / 2 + u * Math.sin(r) + v * Math.cos(r) };
}
const edge = (
  /** @type {number} */ Y,
  /** @type {number} */ x0,
  /** @type {number} */ x1,
  /** @type {number} */ deg,
  /** @type {number} */ lean = 0,
) => {
  const a = see(x0, Y, deg, lean),
    b = see(x1, Y, deg, lean);
  return { x0: a.x, y0: a.y, x1: b.x, y1: b.y, len: Math.hypot(b.x - a.x, b.y - a.y) };
};
const room = (/** @type {number} */ deg, /** @type {number} */ lean = 0) => [
  edge(-120, -80, 80, deg, lean),
  edge(-105, -80, 0, deg, lean),
  edge(115, -80, 80, deg, lean),
  edge(150, -30, 80, deg, lean),
];

describe("the turn from the room's level edges", () => {
  for (const [deg, lean] of [
    [0, 0],
    [4, 0],
    [-4, 1],
    [2, -2],
    [0, 2],
  ])
    it(`a phone turned ${deg} and leaning ${lean} degrees is read to within half a degree`, () => {
      const r = wallTurn(room(deg, lean), W, H);
      expect(Math.abs((Math.atan(r?.turn ?? 9) * 180) / Math.PI - deg)).toBeLessThan(0.5);
    });
  it("edges that do not run along the wall (a chair, a cable) are left out", () => {
    const r = wallTurn(
      [
        ...room(4),
        { x0: 0, y0: 900, x1: 150, y1: 906, len: 150 },
        { x0: 0, y0: 1000, x1: 120, y1: 994, len: 120 },
        { x0: 0, y0: 300, x1: 100, y1: 400, len: 141 },
      ],
      W,
      H,
    );
    expect(Math.abs((Math.atan(r?.turn ?? 9) * 180) / Math.PI - 4)).toBeLessThan(0.5);
  });
  it("only edges low in the picture, or too little edge high up: not known, never zero", () => {
    expect(wallTurn([edge(-120, -80, 80, 4), edge(-105, -80, 80, 4)], W, H)).toBeNull();
    const short = edge(115, 0, (0.8 * TURN_END_MIN * W * D) / f, 4);
    expect(wallTurn([edge(-120, -80, 80, 4), short], W, H)).toBeNull();
    expect(wallTurn([], W, H)).toBeNull();
  });
  it("the cm it adds: what a sheet at one place gives for a body at another place on the turned wall", () => {
    const deg = 4,
      len = (/** @type {number} */ X, /** @type {number} */ h) => see(X, -100, deg).y - see(X, -100 + h, deg).y,
      scale = 29.7 / len(-30, 29.7),
      read = len(45, 170) * scale;
    const add = turnCm(Math.tan((deg * Math.PI) / 180), see(-30, 0, deg).x, see(45, 0, deg).x, read, W, H);
    expect(read).toBeGreaterThan(172.5);
    expect(Math.abs(read - add - 170)).toBeLessThan(0.2);
  });
  it("sheet and athlete at the same place: a turned phone changes nothing", () => {
    expect(turnCm(0.08, 400, 400, 170, W, H)).toBeCloseTo(0, 9);
  });
});
