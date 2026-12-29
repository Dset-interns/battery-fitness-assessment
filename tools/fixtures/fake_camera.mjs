#!/usr/bin/env node
// Synthetic camera footage for the browser tests, made with ffmpeg and kept in .cache/ (never committed, never a
// person): a textured grey scene,
// 1280x720 at 30 fps, that Chrome plays as the fake camera (--use-file-for-fake-video-capture). A loop starts with a
// white MARKER SQUARE in the bottom-right corner
// for half a second (not a full-frame flash: the motion analysis keeps the first frame as its reference picture,
// which must be the scene), so a test can wait for the
// marker and start recording right after it, whatever time the page took to open the camera.
//
//   idle    20 s of the empty scene (the limits, legs and sit-up screens: nothing moves)
//   sprint  20 s: marker 0.5 s, 3.5 s still, then a bright block runs from 12 percent to 94 percent of the frame
// width in 5 s (so it crosses lines
//           at 15 and 85 percent), then still again. The 30 m analyser reads this as a run of known time: the block
// passes the start line at
//           about 4.0 s + (0.15-0.12)/0.82*5 s and the finish line at about 4.0 s + (0.85-0.12)/0.82*5 s, so the 30 m
// time is about 4.45 s.
//
//   node tools/fixtures/fake_camera.mjs          prints the paths (making the files if they are not there)
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { pathToFileURL } from "node:url";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "../..");
export const CACHE = path.join(ROOT, ".cache/fake-camera");

/**
 * The true 30 m time of the sprint clip: from the first movement to the block's centre reaching the finish line
 * (seconds).
 */
export const SPRINT = Object.freeze({
  startX: 0.15,
  finishX: 0.85,
  runFrom: 0.12,
  runTo: 0.94,
  runStartS: 4.0,
  runSeconds: 5.0,
  flashSeconds: 0.5,
});
// First movement is the first frame the block moves (at 4.0 s); the finish is when its centre crosses finishX.
export const SPRINT_TRUE_TIME_S =
  ((SPRINT.finishX - SPRINT.runFrom) / (SPRINT.runTo - SPRINT.runFrom)) * SPRINT.runSeconds;

/** The scene: a still picture with low-frequency structure in both directions (the camera-shift estimate reads row and column brightness profiles, which
 *  white noise would not give) plus a little fine texture. Made once as a PNG (one frame of a slow filter), then
 * looped as video. @returns {string} path */
function texture() {
  const out = path.join(CACHE, "scene.png");
  if (fs.existsSync(out)) return out;
  fs.mkdirSync(CACHE, { recursive: true });
  const r = spawnSync(
    "ffmpeg",
    [
      "-loglevel",
      "error",
      "-y",
      "-f",
      "lavfi",
      "-i",
      "color=c=gray:s=1280x720:r=1:d=1",
      "-vf",
      "format=gray,geq=lum='clip(100+24*sin(X/37.3)+20*sin(X/113.1+1)+22*sin(Y/29.7)+16*sin(Y/71.9+2)+10*sin((X+2*Y)/53.3),0,255)',noise=alls=5:allf=u:all_seed=7",
      "-frames:v",
      "1",
      out,
    ],
    { encoding: "utf8" },
  );
  if (r.status !== 0) throw new Error(`ffmpeg failed (is it installed?): ${r.stderr || r.error}`);
  return out;
}

/**
 * @param {string} name
 * @param {string} filter  a filter_complex that ends in [v]; input 0 is the scene, input 1 a white block
 * @returns {string} path
 */
function make(name, filter) {
  const out = path.join(CACHE, name + ".mjpeg");
  if (fs.existsSync(out)) return out;
  fs.mkdirSync(CACHE, { recursive: true });
  const r = spawnSync(
    "ffmpeg",
    [
      "-loglevel",
      "error",
      "-y",
      "-loop",
      "1",
      "-framerate",
      "30",
      "-t",
      "20",
      "-i",
      texture(),
      "-f",
      "lavfi",
      "-i",
      "color=c=white:s=90x260:r=30:d=20",
      "-filter_complex",
      filter,
      "-map",
      "[v]",
      "-c:v",
      "mjpeg",
      "-q:v",
      "6",
      "-pix_fmt",
      "yuvj420p",
      "-f",
      "mjpeg",
      out,
    ],
    { encoding: "utf8" },
  );
  if (r.status !== 0) throw new Error(`ffmpeg failed (is it installed?): ${r.stderr || r.error}`);
  return out;
}

const TEXTURE = "[0:v]format=yuv420p[bg]";
const FLASH = "drawbox=x=iw*0.92:y=ih*0.86:w=iw*0.08:h=ih*0.14:color=white@1:t=fill:enable='lt(t,0.5)'";

/** @returns {{idle: string, sprint: string}} */
export function ensureFakeCameras() {
  const idle = make("idle", `${TEXTURE};[bg]${FLASH}[v]`);
  const x0 = SPRINT.runFrom * 1280,
    dx = (SPRINT.runTo - SPRINT.runFrom) * 1280;
  const sprint = make(
    "sprint",
    `${TEXTURE};[1:v]format=yuv420p[b];[bg][b]overlay=x='if(lt(t,${SPRINT.runStartS}),${x0},if(lt(t,${SPRINT.runStartS + SPRINT.runSeconds}),${x0}+${dx}*(t-${SPRINT.runStartS})/${SPRINT.runSeconds},${x0 + dx}))-45':y=230,${FLASH}[v]`,
  );
  return { idle, sprint };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  process.stdout.write(JSON.stringify(ensureFakeCameras(), null, 1) + "\n");
