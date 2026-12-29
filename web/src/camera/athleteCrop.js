// An athlete far from the phone is small in the picture, and the pose model works on a small copy of it: it then
// misses them or reads them roughly. So the model gets a square cut out around the athlete, enlarged. Until
// somebody is found the whole picture and its parts are tried in turn.

/**
 * The square is so many times the athlete's height, at least this share of the picture's height; so big is the
 * copy for the model (px). A person is lost after this long (ms), and followed when their middle is further
 * than this share of the square from its middle. Own design.
 */
export const CROP_TALL = 1.9;
export const CROP_LEAST = 0.25;
export const CROP_PX = 512;
export const CROP_LOST_MS = 800;
export const CROP_OFF = 0.2;

/** Points looked at, how sure they must be, and the smallest person (share of the picture's height). Own design. */
const BODY = [0, 11, 12, 23, 24, 27, 28];
const SURE = 0.5;
const SMALL = 0.08;

/** @typedef {{x: number, y: number, side: number}} Square  px of the picture: its corner and side */

/**
 * The square around a person, inside the picture as far as it goes.
 * @param {Array<{x: number, y: number}>} lm 0 to 1 of the picture
 * @param {number} W
 * @param {number} H
 * @returns {Square}
 */
export function squareAround(lm, W, H) {
  const ys = lm.map(p => p.y * H);
  const top = Math.min(...ys);
  const low = Math.max(...ys);
  const side = Math.min(Math.max(W, H), Math.max(CROP_LEAST * H, CROP_TALL * (low - top)));
  const cx = ((lm[23].x + lm[24].x) / 2) * W;
  const cy = (top + low) / 2 - 0.12 * (low - top); // more room above: the arms go up
  return { x: cx - side / 2, y: cy - side / 2, side };
}

/**
 * Points of the square as points of the picture.
 * @param {any[]} lm
 * @param {Square} s
 * @param {number} W
 * @param {number} H
 */
export const fromSquare = (lm, s, W, H) =>
  lm.map(p => ({ ...p, x: (s.x + p.x * s.side) / W, y: (s.y + p.y * s.side) / H }));

/**
 * The part of a picture in a square, enlarged.
 * @param {CanvasImageSource} src
 * @param {Square} s
 * @param {HTMLCanvasElement} out
 * @param {number} [px]
 */
export function drawSquare(src, s, out, px = CROP_PX) {
  if (out.width !== px) {
    out.width = px;
    out.height = px;
  }
  const x = /** @type {CanvasRenderingContext2D} */ (out.getContext("2d", { willReadFrequently: true }));
  x.fillStyle = "#000";
  x.fillRect(0, 0, px, px);
  x.imageSmoothingQuality = "high";
  x.setTransform(px / s.side, 0, 0, px / s.side, (-s.x * px) / s.side, (-s.y * px) / s.side);
  x.drawImage(src, 0, 0);
  x.setTransform(1, 0, 0, 1, 0, 0);
  return out;
}

/** Follows the athlete from picture to picture. */
export function newAthleteCrop() {
  let sq = /** @type {Square|null} */ (null);
  let seen = 0;
  let turn = 0;
  let used = /** @type {Square} */ ({ x: 0, y: 0, side: 1 });
  const c = document.createElement("canvas");
  return {
    square: () => sq,
    /** What the model gets now. @param {CanvasImageSource} src @param {number} W @param {number} H */
    view(src, W, H) {
      if (sq) used = sq;
      else {
        const s = Math.min(W, H);
        const tries = [
          { x: (W - Math.max(W, H)) / 2, y: (H - Math.max(W, H)) / 2, side: Math.max(W, H) },
          { x: 0, y: H - s, side: s },
          { x: W - s, y: H - s, side: s },
          { x: (W - s) / 2, y: H - s, side: s },
        ];
        used = tries[Math.floor(turn++ / 2) % tries.length];
      }
      return drawSquare(src, used, c);
    },
    /**
     * What the model said, in the whole picture; the square follows.
     * @param {any[]|null} lm
     * @param {number} W
     * @param {number} H
     * @param {number} now ms
     * @returns {any[]|null}
     */
    took(lm, W, H, now) {
      const p = lm && lm.length >= 33 ? fromSquare(lm, used, W, H) : null;
      const ys = p ? p.map(q => q.y) : [];
      const ok =
        p !== null &&
        BODY.reduce((s, i) => s + (p[i].visibility ?? 0), 0) / BODY.length >= SURE &&
        Math.max(...ys) - Math.min(...ys) >= SMALL;
      if (!ok) {
        if (sq && now - seen > CROP_LOST_MS) sq = null;
        return null;
      }
      seen = now;
      const want = squareAround(p, W, H);
      if (
        !sq ||
        Math.hypot(want.x + want.side / 2 - sq.x - sq.side / 2, want.y + want.side / 2 - sq.y - sq.side / 2) >
          CROP_OFF * sq.side ||
        want.side > 1.3 * sq.side ||
        want.side < 0.6 * sq.side
      )
        sq = want;
      return p;
    },
  };
}
