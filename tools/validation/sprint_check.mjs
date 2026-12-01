#!/usr/bin/env node
// Checks the 30 m run and the shuttle on real clips, locally, and prints numbers only (ruling C48: the finish is the torso crossing the line).
//
//   node tools/validation/sprint_check.mjs --video clip.mp4 --start 0.12 --finish 0.88 [--truth 5.43] [--shuttle] [--fps 30]
//        [--model lite|full|none] [--pose-every 3] [--json]
//   node tools/validation/sprint_check.mjs --dir clips/ --start 0.12 --finish 0.88 --truth-file truths.csv      (every video in a folder)
//
// --start / --finish   the two lines as fractions of the frame width (0 = left edge, 1 = right edge), as the coach would tap them.
//                      For the shuttle, the start line and the far line.
// --truth              the reference time in seconds (stopwatch or timing gates). --truth-file: a CSV `file,seconds` for a folder.
// --fps                the frame rate of the clip (default 30). The clip is read frame by frame at this rate.
// --model              the pose model to use near the line (default lite; `none` shows what the motion alone gives).
// --pose-every N       read the pose on every Nth frame near the line, as a slower phone would (default 3, about what a mid-range phone manages).
//
// What it does with a clip: it decodes it in a headless Chrome on this machine, runs the app's own motion functions on every frame and the pose model
// only near the finish line, and prints a line of numbers per clip: start, the time the app would report (torso at the line), the time the motion
// centre alone would give, the difference, and, with a truth, the error of each. It never shows, saves or uploads a frame and nothing leaves this machine.
import puppeteer from "puppeteer-core";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { summarise, agreementOverClips } from "./sprintSummary.mjs";

const ROOT = path.resolve(import.meta.dirname, "../..");
const APP = path.join(ROOT, "ios/iphone-pwa"), HARNESS = path.join(import.meta.dirname, "harness");
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".wasm": "application/wasm", ".json": "application/json", ".task": "application/octet-stream" };

function parse(argv) {
  const o = { fps: 30, model: "lite", poseEvery: 3, shuttle: false, json: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i], next = () => argv[++i];
    if (a === "--video") o.video = next(); else if (a === "--dir") o.dir = next();
    else if (a === "--start") o.startX = Number(next()); else if (a === "--finish") o.finishX = Number(next());
    else if (a === "--truth") o.truth = Number(next()); else if (a === "--truth-file") o.truthFile = next();
    else if (a === "--fps") o.fps = Number(next()); else if (a === "--model") o.model = next();
    else if (a === "--pose-every") o.poseEvery = Number(next());
    else if (a === "--shuttle") o.shuttle = true; else if (a === "--json") o.json = true;
    else throw new Error(`Unknown argument ${a}`);
  }
  return o;
}
function validate(o) {
  const bad = [];
  if (!o.video && !o.dir) bad.push("give --video <file> or --dir <folder>");
  if (!(o.startX >= 0 && o.startX <= 1) || !(o.finishX >= 0 && o.finishX <= 1)) bad.push("give --start and --finish as fractions of the frame width, between 0 and 1");
  else if (Math.abs(o.finishX - o.startX) < 0.2) bad.push("the two lines must be at least 0.2 of the frame width apart");
  if (!(o.fps >= 5 && o.fps <= 240)) bad.push("--fps must be between 5 and 240");
  if (!["lite", "full", "none"].includes(o.model)) bad.push("--model must be lite, full or none");
  if (!(Number.isInteger(o.poseEvery) && o.poseEvery >= 1)) bad.push("--pose-every must be a whole number, 1 or more");
  if (o.truth != null && !(o.truth > 0)) bad.push("--truth must be a number of seconds above 0");
  return bad;
}
function truths(file) {
  const m = new Map();
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/).slice(1)) { const [f, s] = line.split(","); if (f && Number(s) > 0) m.set(f.trim(), Number(s)); }
  return m;
}

function serve(clipPath) {
  return http.createServer((req, res) => {
    const u = new URL(req.url, "http://x"), p = decodeURIComponent(u.pathname);
    let f = null;
    if (p === "/clip") f = clipPath; else if (p.startsWith("/app/")) f = path.join(APP, p.slice(5)); else if (p.startsWith("/harness/")) f = path.join(HARNESS, p.slice(9));
    if (!f || !(f === clipPath || f.startsWith(APP) || f.startsWith(HARNESS)) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    const size = fs.statSync(f).size, ct = f === clipPath ? "video/mp4" : types[path.extname(f)] || "application/octet-stream", range = req.headers.range;
    if (range) {                                                     // a video must be seekable
      const m = /bytes=(\d*)-(\d*)/.exec(range), a = m[1] ? Number(m[1]) : 0, b = m[2] ? Number(m[2]) : size - 1;
      res.writeHead(206, { "content-type": ct, "content-range": `bytes ${a}-${b}/${size}`, "accept-ranges": "bytes", "content-length": b - a + 1 });
      return fs.createReadStream(f, { start: a, end: b }).pipe(res);
    }
    res.writeHead(200, { "content-type": ct, "content-length": size, "accept-ranges": "bytes" }); fs.createReadStream(f).pipe(res);
  }).listen(0);
}

async function checkClip(browser, clipPath, o, truth) {
  const server = serve(path.resolve(clipPath)), base = `http://localhost:${server.address().port}`;
  const page = await browser.newPage();
  try {
    await page.goto(base + "/harness/sprint_check.html", { waitUntil: "load" });
    await page.waitForFunction("window.harnessReady === true", { timeout: 15000 });
    const out = await page.evaluate(opt => window.runCheck(opt), { fps: o.fps, startX: o.startX, finishX: o.finishX, shuttle: o.shuttle, model: o.model, poseEvery: o.poseEvery });
    if (out.error) return { file: path.basename(clipPath), error: out.error };
    return { file: path.basename(clipPath), clip_s: Math.round(out.duration * 10) / 10, size: `${out.width}x${out.height}`, pose_delegate: out.poseDelegate,
      ...summarise(out.records, { startX: o.startX, finishX: o.finishX }, { shuttle: o.shuttle, truth, poseMs: out.poseMs }) };
  } finally { await page.close(); server.close(); }
}

const o = parse(process.argv.slice(2)), bad = validate(o);
if (bad.length) { process.stderr.write("sprint_check: " + bad.join("; ") + "\n"); process.exit(2); }
const clips = o.dir ? fs.readdirSync(o.dir).filter(f => /\.(mp4|mov|webm|m4v)$/i.test(f)).sort().map(f => path.join(o.dir, f)) : [o.video];
const tmap = o.truthFile ? truths(o.truthFile) : new Map();
const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required", "--enable-unsafe-swiftshader"] });
const rows = [];
try {
  for (const c of clips) {
    const truth = o.truth ?? tmap.get(path.basename(c)) ?? null;
    let row;
    try { row = await checkClip(browser, c, o, truth); } catch (e) { row = { file: path.basename(c), error: String(e && e.message || e) }; }
    rows.push(row);
    process.stdout.write((o.json ? JSON.stringify(row) : Object.entries(row).filter(([, v]) => v != null).map(([k, v]) => `${k}=${Array.isArray(v) ? v.join("+") : v}`).join("  ")) + "\n");
  }
} finally { await browser.close(); }
const agg = agreementOverClips(rows);
if (agg && !o.json) process.stdout.write(`over ${agg.clips} clips: mean absolute error ${agg.mae_s} s with the torso finish, ${agg.mae_motion_only_s} s with the motion centre alone\n`);
process.exit(rows.some(r => r.error) ? 1 : 0);
