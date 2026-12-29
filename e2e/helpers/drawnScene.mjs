// @ts-nocheck
// A drawn athlete and a drawn ball in a drawn room, with scripted models. Runs in the page, in place of the film of a
// recording: src/camera/mp4Frames.js and src/camera/readPictures.js are answered with this file. No footage.

/** The phone: 100 cm over the floor, looking down by 6 degrees. */
const CAM = { W: 1280, H: 720, fPx: 900, camH: 100, pitch: (-6 * Math.PI) / 180 };
export const TALL = 160;
const PATCH = 14;
const FPS = 30;

const noise = (x, y) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/** A place in the room (cm: x to the right, h over the floor, z ahead) in the picture (px). */
export function toPicture({ x, h, z }) {
  const d = CAM.camH - h;
  const ahead = z * Math.cos(CAM.pitch) - d * Math.sin(CAM.pitch);
  const down = d * Math.cos(CAM.pitch) + z * Math.sin(CAM.pitch);
  return { x: (CAM.fPx * x) / ahead + CAM.W / 2, y: (CAM.fPx * down) / ahead + CAM.H / 2 };
}

/** A wall and floor of patches, so that places can be found again when the phone moves. */
function paintRoom() {
  const c = new OffscreenCanvas(CAM.W + 80, CAM.H + 80);
  const x = c.getContext("2d");
  for (let j = 0; j < c.height; j += PATCH)
    for (let i = 0; i < c.width; i += PATCH) {
      const g = Math.round(90 + 70 * noise(i / PATCH, j / PATCH));
      x.fillStyle = `rgb(${g},${Math.round(g * 0.95)},${Math.round(g * 0.9)})`;
      x.fillRect(i, j, PATCH, PATCH);
    }
  return c;
}
const room = paintRoom();

/** The 33 points of the pose model for a body {x, z, dir: the way it faces, lift, hand: {x, h}}, in cm of the room. */
function joints({ x, z, dir, lift = 0, hand = { x: 6, h: 0.45 * TALL } }) {
  const at = (ahead, h, dz = 0) => ({ x: x + dir * ahead, h: h + lift, z: z + dz });
  const J = Array.from({ length: 33 }, () => at(2, 0.93 * TALL));
  const pair = (left, ahead, h, dz, farAhead = ahead) => {
    J[left] = at(ahead, h, -dz);
    J[left + 1] = at(farAhead, h, dz);
  };
  pair(11, 0, 0.82 * TALL, 8);
  pair(13, hand.x / 2, (0.82 * TALL + hand.h) / 2, 4);
  pair(15, hand.x, hand.h, 4);
  pair(23, 0, 0.52 * TALL, 6);
  pair(25, 2, 0.28 * TALL, 5);
  // the far foot stands 20 cm behind the near one and 2 cm ahead of it
  for (const [i, ahead, h] of [
    [27, 0, 0.05 * TALL],
    [29, -5, 3],
    [31, 17, 2],
  ]) {
    J[i] = at(ahead, h, -5);
    J[i + 1] = at(ahead + 2, h, 15);
  }
  return J;
}

/** @param {any} x the canvas @param {any} body @param {string} [flat] one colour for everything: the outline */
function paintBody(x, body, flat) {
  const J = joints(body);
  const k = CAM.fPx / body.z;
  const line = (a, b, wide, colour) => {
    const p = toPicture(J[a]);
    const q = toPicture(J[b]);
    Object.assign(x, { strokeStyle: flat || colour, lineWidth: wide * k, lineCap: "round" });
    x.beginPath();
    x.moveTo(p.x, p.y);
    x.lineTo(q.x, q.y);
    x.stroke();
  };
  const shoe = (heel, toe) => {
    const lift = body.lift || 0;
    const a = toPicture({ ...J[heel], h: lift });
    const b = toPicture({ ...J[toe], h: lift });
    const left = Math.round(Math.min(a.x, b.x) - 5 * k);
    x.fillStyle = flat || "#eb3c32";
    x.fillRect(left, Math.round(a.y - 7 * k), Math.round(Math.max(a.x, b.x) + 4 * k) - left, Math.round(7 * k));
  };
  for (const near of [1, 0]) {
    line(23 + near, 25 + near, 11, "#1420be");
    line(25 + near, 27 + near, 9, "#1420be");
    shoe(29 + near, 31 + near);
  }
  line(11, 23, 24, "#20b040");
  line(11, 13, 7, "#d0a080");
  line(13, 15, 6, "#d0a080");
  const head = toPicture(J[7]);
  x.fillStyle = flat || "#d0a080";
  x.beginPath();
  x.arc(head.x, head.y, 0.07 * TALL * k, 0, 7);
  x.fill();
}

/** @type {any} what is drawn: {body(t), ball?(t), move?(t), film?: false} */ let scene;
let now = 0;
export const show = s => {
  scene = s;
};
const moved = t => (scene.move ? scene.move(t) : { x: 0, y: 0 });

function paint(t) {
  now = t;
  globalThis.__square = null;
  const c = document.createElement("canvas");
  c.width = CAM.W;
  c.height = CAM.H;
  const x = c.getContext("2d", { willReadFrequently: true });
  x.translate(moved(t).x, moved(t).y);
  x.drawImage(room, -40, -40);
  paintBody(x, scene.body(t));
  const ball = scene.ball && scene.ball(t);
  if (!ball) return c;
  const p = toPicture(ball);
  x.fillStyle = "#181008";
  x.beginPath();
  x.arc(p.x, p.y, (ball.r * CAM.fPx) / ball.z, 0, 7);
  x.fill();
  return c;
}

/** The square that was cut out for the model last (see the test), else the whole picture. */
const cutOut = () => globalThis.__square || { x: 0, y: 0, side: null };

function detect() {
  const s = cutOut();
  const m = moved(now);
  const landmarks = joints(scene.body(now)).map(j => {
    const p = toPicture(j);
    return {
      x: (p.x + m.x - s.x) / (s.side || CAM.W),
      y: (p.y + m.y - s.y) / (s.side || CAM.H),
      z: 0,
      visibility: 0.95,
    };
  });
  return { landmarks: [landmarks], segmentationMasks: [{ s, t: now, close() {} }] };
}
export const model = { detect, detectForVideo: detect };

export function readMask({ s, t }) {
  const N = 256;
  const x = new OffscreenCanvas(N, N).getContext("2d", { willReadFrequently: true });
  const m = moved(t);
  const kx = N / (s.side || CAM.W);
  const ky = N / (s.side || CAM.H);
  x.setTransform(kx, 0, 0, ky, (m.x - s.x) * kx, (m.y - s.y) * ky);
  paintBody(x, scene.body(t), "#fff");
  const { data } = x.getImageData(0, 0, N, N);
  return { w: N, h: N, data: Float32Array.from({ length: N * N }, (_, i) => data[4 * i + 3] / 255), thr: 0.5 };
}

// ---- in place of the film
export const openFrames = async () =>
  scene.film === false ? null : { times: Array.from({ length: 6 * FPS }, (_, i) => Math.round((i * 1000) / FPS)) };

export async function picturesAt(_blob, _film, times, work) {
  for (const t of [...times].sort((a, b) => a - b)) await work(paint(t), t);
}
