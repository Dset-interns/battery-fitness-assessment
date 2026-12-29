// The picture kept with a set of sit-ups: every sit-up at its top, counted, not sure or not counted, with the
// reason under it. For checking the count by eye.
import { renderReason } from "../../scoring/reasons.js";
import { PICTURE_QUALITY } from "../shared/linePictures.js";
import { TILE_H, TILE_W } from "./read.js";
/** @typedef {import("./judge.js").Rep} Rep */
/** @typedef {import("./read.js").Tile} Tile */

const L = (/** @type {string} */ lang, /** @type {string} */ en, /** @type {string} */ hi) => (lang === "hi" ? hi : en);

/** Two beside each other; the height of the words under a picture (px). Layout only. */
const ACROSS = 2;
const WORDS_H = 96;
const GAP = 12;

/** @type {Readonly<Record<string, string>>} */
const COLOUR = Object.freeze({ yes: "#13704A", unsure: "#D97B4E", no: "#B0261E" });

/**
 * What is said under one picture.
 * @param {Rep} r
 * @param {string} lang
 * @returns {{state: "yes"|"unsure"|"no", head: string, why: string}}
 */
export function tileWords(r, lang) {
  const list = r.counted ? r.unsure : r.fouls;
  const state = !r.counted ? "no" : r.unsure.length ? "unsure" : "yes";
  return {
    state,
    head: `${r.n} · ${state === "no" ? L(lang, "Not counted", "गिना नहीं गया") : state === "unsure" ? L(lang, "Counted, not sure", "गिना गया, पक्का नहीं") : L(lang, "Counted", "गिना गया")}`,
    why: list.map(code => renderReason({ code }, lang === "hi" ? "hi" : "en")).join(" · "),
  };
}

/**
 * The kept picture of a sit-up: the one with the back highest in its time.
 * @param {Rep} r
 * @param {Tile[]} tiles
 * @returns {Tile|null}
 */
export const tileOf = (r, tiles) =>
  tiles
    .filter(k => k.t >= r.startMs && k.t <= r.tMs)
    .reduce((a, b) => (!a || b.torso > a.torso ? b : a), /** @type {Tile|null} */ (null));

/**
 * Words in lines no wider than `most`, two at the most.
 * @param {(s: string) => number} wide
 * @param {string} text
 * @param {number} most
 * @returns {string[]}
 */
export function inLines(wide, text, most) {
  const out = /** @type {string[]} */ ([]);
  let line = "";
  for (const w of text.split(" ")) {
    const next = line ? line + " " + w : w;
    if (line && wide(next) > most) {
      out.push(line);
      line = w;
    } else line = next;
  }
  if (line) out.push(line);
  if (out.length > 2) {
    let s = out[1];
    while (s && wide(s + "…") > most) s = s.slice(0, -1);
    return [out[0], s + "…"];
  }
  return out;
}

/** @param {Rep[]} reps @param {Tile[]} tiles @param {string} lang @returns {Promise<Blob|null>} */
export function situpsPictureOf(reps, tiles, lang) {
  if (!reps.length || !tiles.length) return Promise.resolve(null);
  const c = document.createElement("canvas");
  const row = TILE_H + WORDS_H + GAP;
  c.width = ACROSS * TILE_W + (ACROSS + 1) * GAP;
  c.height = Math.ceil(reps.length / ACROSS) * row + GAP;
  const x = /** @type {CanvasRenderingContext2D} */ (c.getContext("2d"));
  x.fillStyle = "#111318";
  x.fillRect(0, 0, c.width, c.height);
  x.textBaseline = "top";
  reps.forEach((r, i) => {
    const X = GAP + (i % ACROSS) * (TILE_W + GAP);
    const Y = GAP + Math.floor(i / ACROSS) * row;
    const k = tileOf(r, tiles);
    const w = tileWords(r, lang);
    x.fillStyle = "#36457A";
    x.fillRect(X, Y, TILE_W, TILE_H);
    if (k) x.drawImage(k.canvas, X, Y);
    x.fillStyle = COLOUR[w.state];
    x.fillRect(X, Y + TILE_H, TILE_W, WORDS_H);
    x.fillStyle = "#fff";
    x.font = "700 24px -apple-system, sans-serif";
    x.fillText(w.head, X + 10, Y + TILE_H + 8);
    x.font = "600 19px -apple-system, sans-serif";
    inLines(s => x.measureText(s).width, w.why, TILE_W - 20).forEach((s, j) =>
      x.fillText(s, X + 10, Y + TILE_H + 40 + 25 * j),
    );
  });
  return new Promise(ok => c.toBlob(ok, "image/jpeg", PICTURE_QUALITY));
}

/**
 * What is said under the pictures.
 * @param {{counted: number, reps: number, unsure: number, byPicture: number|null}} s
 * @param {string} lang
 * @returns {string[]}
 */
export function situpsSumLines(s, lang) {
  return [
    L(lang, `${s.counted} of ${s.reps} sit-ups counted`, `${s.reps} में से ${s.counted} सिट-अप गिने गए`) +
      (s.unsure
        ? L(lang, `, ${s.unsure} of them not sure: look at the orange ones`, `, इनमें ${s.unsure} पक्के नहीं: नारंगी वाले देखें`)
        : ""),
    s.byPicture === null
      ? L(lang, "The movement in the picture could not be counted", "तस्वीर की हरकत गिनी नहीं जा सकी")
      : L(
          lang,
          `Counted a second time from the movement in the picture: ${s.byPicture}`,
          `तस्वीर की हरकत से दूसरी गिनती: ${s.byPicture}`,
        ),
  ];
}
