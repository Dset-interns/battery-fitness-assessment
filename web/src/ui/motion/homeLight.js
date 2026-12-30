// The living background of the home page: draws the light (lightShader.js), listens to the finger and moves it
// (lightForces.js). It draws only while something moves, and lets go of its memory when the home page is not seen.
// Without a graphics chip, or before the picture is there, the page keeps its plain colours (.hm-bg in home.css).
import { MAX_WAVES, atRest, drag, letGo, step, touch } from "./lightForces.js";
import { FRAGMENT, VERTEX } from "./lightShader.js";
import { still } from "./tokens.js";

/** Not sharper than this many screen points for one px: more is not seen and costs time. Own design. */
const SHARPEST = 3;
/** A phone that needs longer than this for a picture (ms, the middle of so many) draws it coarser. Own design. */
const SLOW = Object.freeze({ ms: 26, of: 14, scale: 0.7, least: 1.25 });

/** How much of each colour, light and dark (the colours themselves are in home.css). */
const MUCH = Object.freeze({
  light: { much: [0.75, 0.55, 0.8, 0.1], dots: [0.62, 0.3] },
  dark: { much: [0.8, 0.65, 0.62, 0.08], dots: [0.8, 0.24] },
});
const COLOURS = ["top", "low", "side", "quiet", "bright", "shine", "gap", "dot"];

/** A colour as the eye sees it (OKLab), so that mixing two never turns grey. @param {string} hex @returns {number[]} */
export function eyeColour(hex) {
  const [r, g, b] = [1, 3, 5].map(i => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** @param {WebGLRenderingContext} gl @returns {(name: string) => WebGLUniformLocation|null} */
function program(gl) {
  const p = gl.createProgram();
  for (const [kind, text] of /** @type {Array<[number, string]>} */ ([
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ])) {
    const s = /** @type {WebGLShader} */ (gl.createShader(kind));
    gl.shaderSource(s, text);
    gl.compileShader(s);
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`light: ${gl.getProgramInfoLog(p) || "no program"}`);
  gl.useProgram(p);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const at = gl.getAttribLocation(p, "p");
  gl.enableVertexAttribArray(at);
  gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
  return name => gl.getUniformLocation(p, name);
}

/** @param {WebGLRenderingContext} gl @param {HTMLImageElement} image */
function lightPicture(gl, image) {
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);
  for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
  for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
}

/**
 * Puts the light on a canvas. @param {HTMLCanvasElement} canvas @param {HTMLImageElement} image
 * @returns {null|{paint: (host: Element, dark: boolean) => void, draw: (f: import("./lightForces.js").Forces,
 *   w: number, h: number, scale: number) => void}} null: this phone cannot
 */
function painter(canvas, image) {
  const gl = canvas.getContext("webgl", { alpha: false, antialias: false, depth: false, preserveDrawingBuffer: true });
  if (!gl) return null;
  const at = program(gl);
  lightPicture(gl, image);
  return {
    paint(host, dark) {
      const css = getComputedStyle(host);
      for (const c of COLOURS)
        gl.uniform3fv(at(c === "dot" ? "dot_" : c), eyeColour(css.getPropertyValue(`--li-${c}`).trim()));
      const m = MUCH[dark ? "dark" : "light"];
      gl.uniform4fv(at("much"), m.much);
      gl.uniform2fv(at("dots"), m.dots);
    },
    draw(f, w, h, scale) {
      const [W, H] = [Math.round(w * scale), Math.round(h * scale)];
      if (canvas.width !== W || canvas.height !== H) {
        canvas.width = W;
        canvas.height = H;
      }
      gl.viewport(0, 0, W, H);
      gl.uniform2f(at("size"), w, h);
      gl.uniform1f(at("scale"), H / h);
      gl.uniform3f(at("finger"), f.x, f.y, f.pull);
      gl.uniform2f(at("speed"), f.vx * f.pull, f.vy * f.pull);
      const waves = Array.from({ length: MAX_WAVES }, (_, i) => f.waves[i] || { x: 0, y: 0, age: 0, power: 0 });
      gl.uniform4fv(
        at("waves"),
        waves.flatMap(v => [v.x, v.y, v.age, v.power]),
      );
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}

/** Coarser when this phone is too slow. @returns {(ms: number, scale: number) => number} the scale from now on */
function pacer() {
  let times = /** @type {number[]} */ ([]);
  return (ms, scale) => {
    times.push(ms);
    if (times.length < SLOW.of) return scale;
    const middle = times.sort((a, b) => a - b)[SLOW.of >> 1];
    times = [];
    return middle > SLOW.ms ? Math.max(scale * SLOW.scale, Math.min(scale, SLOW.least)) : scale;
  };
}

/**
 * The phone was turned, or took its graphics memory back; and when the page is gone, one point is enough to keep,
 * because the camera needs the memory.
 * @param {HTMLCanvasElement} canvas @param {Window} win @param {() => void} once @param {() => void} anew
 */
function watch(canvas, win, once, anew) {
  canvas.addEventListener("webglcontextlost", e => e.preventDefault());
  canvas.addEventListener("webglcontextrestored", anew);
  win.addEventListener("resize", once);
  new IntersectionObserver(([e]) => {
    if (!e.isIntersecting && !canvas.isConnected) canvas.width = canvas.height = 1;
  }).observe(canvas);
}

/**
 * @param {Document} doc @param {string} picture the address of the light picture
 * @param {(message: string) => void} failed told once when the phone cannot draw it
 * @returns {(host: HTMLElement) => void} call it with .hm-bg each time the home page has been drawn
 */
export function createHomeLight(doc, picture, failed) {
  const win = /** @type {Window} */ (doc.defaultView);
  const canvas = doc.createElement("canvas");
  const image = new Image();
  const f = atRest();
  /** @type {ReturnType<typeof painter>} */ let light = null;
  /** @type {HTMLElement|null} */ let host = null;
  let scale = Math.min(win.devicePixelRatio || 1, SHARPEST);
  let raf = 0;
  let last = 0;
  const pace = pacer();
  const seen = () => !!host && canvas.isConnected && !doc.hidden;
  const once = () => {
    if (light && host && canvas.isConnected) light.draw(f, host.clientWidth, host.clientHeight, scale);
  };
  const frame = (/** @type {number} */ now) => {
    raf = 0;
    if (!seen()) return void Object.assign(f, atRest());
    if (last) scale = pace(now - last, scale);
    const more = step(f, last ? (now - last) / 1000 : 1 / 60);
    last = more ? now : 0;
    once();
    if (more) raf = win.requestAnimationFrame(frame);
  };
  const go = () => {
    if (!raf && light) raf = win.requestAnimationFrame(frame);
  };
  const start = () => {
    if (!host || !image.complete || !image.naturalWidth) return;
    try {
      light ||= painter(canvas, image);
      if (!light) return failed("no graphics");
      if (canvas.parentNode !== host) host.appendChild(canvas);
      light.paint(host, doc.documentElement.dataset.theme === "dark");
      once();
    } catch (e) {
      canvas.remove();
      host = null;
      failed(e instanceof Error ? e.message : String(e));
    }
  };
  listen(doc, f, () => seen() && !still(doc), go);
  image.onload = start;
  image.src = picture;
  watch(canvas, win, once, () => {
    light = null;
    start();
  });
  return at => {
    host = at;
    start();
  };
}

/**
 * The finger, wherever it is on the home page, also on a button: it only looks, the tap goes where it should.
 * @param {Document} doc @param {import("./lightForces.js").Forces} f @param {() => boolean} on @param {() => void} go
 */
function listen(doc, f, on, go) {
  const quiet = { capture: true, passive: true };
  const inPage = (/** @type {PointerEvent} */ e) => !!(/** @type {Element} */ (e.target).closest?.(".hm"));
  doc.addEventListener(
    "pointerdown",
    e => {
      if (!e.isPrimary || !on() || !inPage(e)) return;
      touch(f, e.clientX, e.clientY);
      go();
    },
    quiet,
  );
  doc.addEventListener("pointermove", e => e.isPrimary && drag(f, e.clientX, e.clientY), quiet);
  doc.addEventListener("pointerup", () => letGo(f), quiet);
  // a list that scrolls takes the pointer away (pointercancel), but the finger is still there: go on with it
  doc.addEventListener("pointercancel", e => e.pointerType !== "touch" && letGo(f), quiet);
  doc.addEventListener("touchmove", e => drag(f, e.touches[0].clientX, e.touches[0].clientY), quiet);
  for (const n of ["touchend", "touchcancel"]) doc.addEventListener(n, () => letGo(f), quiet);
}
