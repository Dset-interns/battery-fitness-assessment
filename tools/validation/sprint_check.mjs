#!/usr/bin/env node
// Checks the 30 m run and the shuttle on real clips, locally, and prints numbers only (ruling C48: the finish is the
// torso crossing the line).
//
//   node tools/validation/sprint_check.mjs --video clip.mp4 --start 0.12 --finish 0.88 [--truth 5.43] [--shuttle]
// [--fps 30]
//        [--model lite|full|none] [--pose-every 3] [--json]
//   node tools/validation/sprint_check.mjs --dir clips/ --start 0.12 --finish 0.88 --truth-file truths.csv
// (every video in a folder)
//
// --start / --finish   the two lines as fractions of the frame width (0 = left edge, 1 = right edge), as the coach
// would tap them.
//                      For the shuttle, the start line and the far line.
// --truth              the reference time in seconds (stopwatch or timing gates). --truth-file: a CSV `file,seconds`
// for a folder.
// --fps                the frame rate of the clip (default 30). The clip is read frame by frame at this rate.
// --model              the pose model to use near the line (default lite; `none` shows what the motion alone gives).
// --pose-every N       read the pose on every Nth frame near the line, as a slower phone would (default 3, about what
// a mid-range phone manages).
//
// What it does with a clip: it decodes it in a headless Chrome on this machine, runs the app's own motion functions
// on every frame and the pose model
// only near the finish line, and prints a line of numbers per clip: start, the time the app would report (torso at
// the line), the time the motion
// centre alone would give, the difference, and, with a truth, the error of each. It never shows, saves or uploads a
// frame and nothing leaves this machine.
import puppeteer from "puppeteer-core";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { summarise, agreementOverClips } from "./sprintSummary.mjs";

const ROOT = path.resolve(import.meta.dirname, "../..");
const APP = path.join(ROOT, "web"),
  HARNESS = path.join(import.meta.dirname, "harness");
const CHROME = process.env.CHROME || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
/**
 * The command line, parsed.
 * @typedef {object} CliOptions
 * @property {number} fps
 * @property {string} model  lite, full or none
 * @property {number} poseEvery
 * @property {boolean} shuttle
 * @property {boolean} json
 * @property {string} [video]
 * @property {string} [dir]
 * @property {number} [startX]  fraction of the frame width; undefined until given (validate checks it)
 * @property {number} [finishX]
 * @property {number} [truth]
 * @property {string} [truthFile]
 */
/**
 * What the page (harness/sprint_check.html) is asked to do: the options it reads. @typedef {{fps: number, startX:
 * number, finishX: number, shuttle: boolean, model: string, poseEvery: number}} RunCheckOptions
 */
/**
 * What window.runCheck in the harness page resolves to: { error } or the frame records and the clip's facts.
 * @typedef {object} RunCheckResult
 * @property {string} [error]
 * @property {import("./sprintSummary.mjs").FrameRecord[]} records
 * @property {number|null} poseMs
 * @property {string} poseDelegate
 * @property {number} width
 * @property {number} height
 * @property {number} duration
 */
/**
 * One printed line: the clip's file name, then either an error or the facts and the summary. @typedef {{file:
 * string, clip_s?: number, size?: string, pose_delegate?: string} &
 * Partial<import("./sprintSummary.mjs").SprintSummary>} ClipRow
 */

/** @type {Record<string, string>} */
const types = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".wasm": "application/wasm",
  ".json": "application/json",
  ".task": "application/octet-stream",
};

/** @param {string[]} argv @returns {CliOptions} */
function parse(argv) {
  /** @type {CliOptions} */
  const o = { fps: 30, model: "lite", poseEvery: 3, shuttle: false, json: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i],
      next = () => argv[++i];
    if (a === "--video") o.video = next();
    else if (a === "--dir") o.dir = next();
    else if (a === "--start") o.startX = Number(next());
    else if (a === "--finish") o.finishX = Number(next());
    else if (a === "--truth") o.truth = Number(next());
    else if (a === "--truth-file") o.truthFile = next();
    else if (a === "--fps") o.fps = Number(next());
    else if (a === "--model") o.model = next();
    else if (a === "--pose-every") o.poseEvery = Number(next());
    else if (a === "--shuttle") o.shuttle = true;
    else if (a === "--json") o.json = true;
    else throw new Error(`Unknown argument ${a}`);
  }
  return o;
}
/** @param {CliOptions} o @returns {string[]} */
function validate(o) {
  /** @type {string[]} */
  const bad = [];
  // startX and finishX are undefined when not given; every comparison with undefined is false, which makes the
  // message below appear
  const startX = /** @type {number} */ (o.startX),
    finishX = /** @type {number} */ (o.finishX);
  if (!o.video && !o.dir) bad.push("give --video <file> or --dir <folder>");
  if (!(startX >= 0 && startX <= 1) || !(finishX >= 0 && finishX <= 1))
    bad.push("give --start and --finish as fractions of the frame width, between 0 and 1");
  else if (Math.abs(finishX - startX) < 0.2) bad.push("the two lines must be at least 0.2 of the frame width apart");
  if (!(o.fps >= 5 && o.fps <= 240)) bad.push("--fps must be between 5 and 240");
  if (!["lite", "full", "none"].includes(o.model)) bad.push("--model must be lite, full or none");
  if (!(Number.isInteger(o.poseEvery) && o.poseEvery >= 1)) bad.push("--pose-every must be a whole number, 1 or more");
  if (o.truth != null && !(o.truth > 0)) bad.push("--truth must be a number of seconds above 0");
  return bad;
}
/** @param {string} file @returns {Map<string, number>} */
function truths(file) {
  const m = new Map();
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/).slice(1)) {
    const [f, s] = line.split(",");
    if (f && Number(s) > 0) m.set(f.trim(), Number(s));
  }
  return m;
}

/** @param {string} clipPath */
function serve(clipPath) {
  return http
    .createServer((req, res) => {
      const u = new URL(/** @type {string} */ (req.url), "http://x"),
        p = decodeURIComponent(u.pathname);
      let f = null;
      if (p === "/clip") f = clipPath;
      else if (p.startsWith("/app/")) f = path.join(APP, p.slice(5));
      else if (p.startsWith("/harness/")) f = path.join(HARNESS, p.slice(9));
      if (
        !f ||
        !(f === clipPath || f.startsWith(APP) || f.startsWith(HARNESS)) ||
        !fs.existsSync(f) ||
        fs.statSync(f).isDirectory()
      ) {
        res.writeHead(404);
        return res.end();
      }
      const size = fs.statSync(f).size,
        ct = f === clipPath ? "video/mp4" : types[path.extname(f)] || "application/octet-stream",
        range = req.headers.range;
      if (range) {
        // a video must be seekable
        const m = /bytes=(\d*)-(\d*)/.exec(range);
        if (!m) {
          res.writeHead(416, { "content-range": `bytes */${size}` });
          return res.end();
        } // a malformed Range header
        const a = m[1] ? Number(m[1]) : 0,
          b = m[2] ? Number(m[2]) : size - 1;
        res.writeHead(206, {
          "content-type": ct,
          "content-range": `bytes ${a}-${b}/${size}`,
          "accept-ranges": "bytes",
          "content-length": b - a + 1,
        });
        return fs.createReadStream(f, { start: a, end: b }).pipe(res);
      }
      res.writeHead(200, { "content-type": ct, "content-length": size, "accept-ranges": "bytes" });
      fs.createReadStream(f).pipe(res);
    })
    .listen(0);
}

/**
 * @param {import("puppeteer-core").Browser} browser
 * @param {string} clipPath
 * @param {CliOptions} o  validated: the two lines are numbers
 * @param {number|null} truth
 * @returns {Promise<ClipRow>}
 */
async function checkClip(browser, clipPath, o, truth) {
  const server = serve(path.resolve(clipPath)),
    base = `http://localhost:${/** @type {import("node:net").AddressInfo} */ (server.address()).port}`;
  const lines = { startX: /** @type {number} */ (o.startX), finishX: /** @type {number} */ (o.finishX) };
  const page = await browser.newPage();
  try {
    await page.goto(base + "/harness/sprint_check.html", { waitUntil: "load" });
    await page.waitForFunction("window.harnessReady === true", { timeout: 15000 });
    // runCheck is set by the harness page, not by the DOM lib
    const out = await page.evaluate(
      /** @param {RunCheckOptions} opt @returns {Promise<RunCheckResult>} */ opt =>
        /** @type {{runCheck: (opt: RunCheckOptions) => Promise<RunCheckResult>}} */ (
          /** @type {unknown} */ (window)
        ).runCheck(opt),
      {
        fps: o.fps,
        startX: lines.startX,
        finishX: lines.finishX,
        shuttle: o.shuttle,
        model: o.model,
        poseEvery: o.poseEvery,
      },
    );
    if (out.error) return { file: path.basename(clipPath), error: out.error };
    return {
      file: path.basename(clipPath),
      clip_s: Math.round(out.duration * 10) / 10,
      size: `${out.width}x${out.height}`,
      pose_delegate: out.poseDelegate,
      ...summarise(out.records, lines, { shuttle: o.shuttle, truth, poseMs: out.poseMs }),
    };
  } finally {
    await page.close();
    server.close();
  }
}

const o = parse(process.argv.slice(2)),
  bad = validate(o);
if (bad.length) {
  process.stderr.write("sprint_check: " + bad.join("; ") + "\n");
  process.exit(2);
}
const clips = /** @type {string[]} */ (
  o.dir
    ? fs
        .readdirSync(o.dir)
        .filter(f => /\.(mp4|mov|webm|m4v)$/i.test(f))
        .sort()
        .map(f => path.join(/** @type {string} */ (o.dir), f))
    : [o.video]
);
const tmap = o.truthFile ? truths(o.truthFile) : new Map();
// headless "new" is a valid value for Chrome's new headless mode; the types only list true, false and "shell"
const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: /** @type {boolean} */ (/** @type {unknown} */ ("new")),
  args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required", "--enable-unsafe-swiftshader"],
});
/** @type {ClipRow[]} */
const rows = [];
try {
  for (const c of clips) {
    const truth = o.truth ?? tmap.get(path.basename(c)) ?? null;
    /** @type {ClipRow} */
    let row;
    try {
      row = await checkClip(browser, c, o, truth);
    } catch (e) {
      row = { file: path.basename(c), error: String((e instanceof Error && e.message) || e) };
    }
    rows.push(row);
    process.stdout.write(
      (o.json
        ? JSON.stringify(row)
        : Object.entries(row)
            .filter(([, v]) => v != null)
            .map(([k, v]) => `${k}=${Array.isArray(v) ? v.join("+") : v}`)
            .join("  ")) + "\n",
    );
  }
} finally {
  await browser.close();
}
const agg = agreementOverClips(rows);
if (agg && !o.json)
  process.stdout.write(
    `over ${agg.clips} clips: mean absolute error ${agg.mae_s} s with the torso finish, ${agg.mae_motion_only_s} s with the motion centre alone\n`,
  );
process.exit(rows.some(r => r.error) ? 1 : 0);
