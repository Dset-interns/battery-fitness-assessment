// @ts-nocheck
// The screen where two dots are put on the ends of a thing of known length.
import { persist } from "../app/save.js";
import { state } from "../app/state.js";
import { frameSize as camFrameSize, layerBox, layerPoint } from "../camera/camWorld.js";
import { t } from "../shared/i18n.js";
import { pinned as a4Pinned } from "../vision/sheet/liveA4.js";
import {
  SCALE_PRESETS,
  clampToPicture,
  containFit,
  defaultHandles,
  parseLengthCm,
  scaleFrom,
} from "../vision/sheet/scalePick.js";
import { saveCalib } from "./scale.js";
import { findEnds, loadSheets, outlineAt, snapTo } from "./scalePickerSheets.js";
import { drawPicker, showLoupe } from "./scalePickerView.js";
import { capHint } from "./screen.js";

/** The picture is laid out again this long after the phone was turned. */
const TURNED_MS = 350;

const byId = id => document.getElementById(id);
const fitNow = p => containFit(layerBox(p.wrap).w, layerBox(p.wrap).h, p.W, p.H);

/** Everything one open picker knows. */
function newPicker(cap, checkMode, wrap, ov) {
  const p = {
    cap,
    checkMode,
    // Sheet mode (height, vertical jump, broad jump): the length is the A4 long side and nothing else, so no number
    // can be typed. The sheets the camera finds are marked with rings and a dot let go near a ring snaps onto it, so
    // a reflection beside the sheet is passed over by touching the right one.
    sheetMode: cap.liveRef && !checkMode,
    wrap,
    ov,
    W: cap.frameW,
    H: cap.frameH,
    el: {
      dots: [byId("spH0"), byId("spH1")],
      line: byId("spLine"),
      sheets: byId("spCands"),
      info: byId("spHelp"),
      save: byId("spSave"),
      loupe: byId("spLoupe"),
      lengths: [...ov.querySelectorAll(".spseg button")],
      other: byId("spOther"),
      typed: byId("spLen"),
      find: byId("spFind"),
    },
    pts: cap.spPts ? cap.spPts.map(q => ({ ...q })) : defaultHandles(cap.frameW, cap.frameH),
    cm: SCALE_PRESETS[0].cm,
    drag: -1, // which dot the finger holds
    start: null,
    note: "",
    // Save waits until the dots were placed: found by the app, or moved by hand (default dots saved as they are gave
    // a scale of nonsense)
    placed: !!cap.spPts,
    sheets: [],
    chosen: null, // the outline of the sheet the dots were put on by Find
    finding: false,
  };
  p.fit = fitNow(p);
  p.length = () => {
    const on = p.el.lengths.find(b => b.getAttribute("aria-checked") === "true");
    return on?.dataset.len === "other" ? parseLengthCm(p.el.typed.value) : p.cm;
  };
  return p;
}

function bindDot(p, dot, i) {
  const redraw = () => {
    drawPicker(p);
    showLoupe(p);
  };
  dot.onpointerdown = e => {
    p.placed = true;
    p.drag = i;
    p.start = { ...layerPoint(e.clientX, e.clientY, p.wrap), p: { ...p.pts[i] } };
    dot.setPointerCapture(e.pointerId);
    e.preventDefault();
    redraw();
  };
  dot.onpointermove = e => {
    if (p.drag !== i || !p.start) return;
    const at = layerPoint(e.clientX, e.clientY, p.wrap);
    const x = p.start.p.x + (at.x - p.start.x) / p.fit.s;
    const y = p.start.p.y + (at.y - p.start.y) / p.fit.s;
    const moved = clampToPicture({ x, y }, p.W, p.H);
    // only while the finger is moving the dot: it jumps onto the nearest found end, and stays where it is put if none
    // is near
    p.pts[i] = p.sheetMode ? snapTo(p, moved) : moved;
    redraw();
  };
  dot.onpointerup = dot.onpointercancel = () => {
    p.drag = -1;
    p.start = null;
    redraw();
  };
}

function bindLength(p, button) {
  button.onclick = () => {
    p.el.lengths.forEach(b => b.setAttribute("aria-checked", String(b === button)));
    const other = button.dataset.len === "other";
    p.el.other.classList.toggle("on", other);
    if (other) p.el.typed.focus();
    else p.cm = Number(button.dataset.len);
    drawPicker(p);
  };
}

/** The dots go onto the sheet that was found; its long side is the length. */
function putDotsOn(p, ends) {
  p.pts = ends;
  p.cm = SCALE_PRESETS[0].cm;
  p.el.lengths.forEach((b, i) => b.setAttribute("aria-checked", String(i === 0)));
  p.el.other.classList.remove("on");
  p.placed = true;
  loadSheets(p);
  p.chosen = outlineAt(p);
}

/** Finds the sheet and puts the dots on its two ends; the assessor still checks them and presses Save. */
async function autoFind(p) {
  if (p.finding) return;
  p.finding = true;
  p.el.find.disabled = true;
  p.note = "";
  p.el.info.className = "";
  p.el.info.textContent = t("Looking for the sheet...", "शीट खोज रहे हैं...");
  const ends = await findEnds(p);
  if (ends) putDotsOn(p, ends);
  p.note = ends
    ? t(
        "Found the sheet. Check that the dots are on its two ends, then Save.",
        "शीट मिल गई। देखें कि बिंदु उसके दोनों सिरों पर हैं, फिर सहेजें।",
      )
    : t(
        "Could not find the sheet. Put the dots on its two ends by hand.",
        "शीट नहीं मिली। बिंदुओं को उसके दोनों सिरों पर हाथ से रखें।",
      );
  p.finding = false;
  p.el.find.disabled = false;
  drawPicker(p);
}

/**
 * The phone is turned while the picker is open: the picture is laid out again so the dots stay on the picture. If the
 * camera's own picture turned too (its size changed) the dots no longer mean anything, so the picker closes and says
 * so.
 */
function afterTurn(p) {
  if (!p.wrap.classList.contains("spm")) return;
  const now = camFrameSize(p.cap.videoEl);
  if (p.cap.videoEl.videoWidth && (now.w !== p.W || now.h !== p.H)) {
    p.close();
    capHint(p.cap, t("The picture turned. Open the A4 sheet setting again.", "तस्वीर घूम गई। A4 शीट की सेटिंग फिर से खोलें।"));
    return;
  }
  p.fit = fitNow(p);
  drawPicker(p);
}

function bindClose(p) {
  let timer = 0;
  const onResize = () => {
    clearTimeout(timer);
    timer = setTimeout(() => afterTurn(p), TURNED_MS);
  };
  window.addEventListener("resize", onResize);
  p.close = () => {
    window.removeEventListener("resize", onResize);
    clearTimeout(timer);
    p.wrap.classList.remove("spm");
    document.body.style.overflow = "";
  };
  byId("spClose").onclick = byId("spCancel").onclick = p.close;
}

/** The sheet the assessor chose is kept: the live look follows it and no other shape takes its place. */
function pinSheet(p, longPx) {
  const { cap, pts, chosen } = p;
  const kind = /** @type {"upright"} */ ("upright");
  const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
  const pin = { live: true, pinned: true, a4Kind: kind, pitch0: null };
  Object.assign(state.calib[cap.test.key], pin, chosen ? { corners: chosen } : {});
  persist();
  cap.liveSt = a4Pinned({ longPx, mid, ends: pts.map(q => ({ x: q.x, y: q.y })), kind });
}

function save(p) {
  if (p.checkMode) return p.close();
  const L = p.length();
  if (L === null) return;
  const r = scaleFrom(L, p.pts[0], p.pts[1], p.H);
  if (!r.ok) return;
  p.cap.spPts = p.pts.map(q => ({ ...q }));
  state.lastRefCm = L;
  saveCalib(p.cap, "tape", L, r.px);
  if (p.sheetMode) pinSheet(p, r.px);
  p.close();
}

/**
 * @param {any} cap
 * @param {boolean} [checkMode]  the same two dots, but they only measure: the length between them in cm, from the scale
 *   that is saved. For checking the scale against a rod or a tape of known length.
 */
export function openScalePicker(cap, checkMode = false) {
  const wrap = cap.videoEl.closest(".cam-wrap");
  const ov = byId("spOv");
  if (!wrap || !ov || !cap.frameW) return capHint(cap, t("The camera is not ready yet.", "कैमरा अभी तैयार नहीं है।"));
  const p = newPicker(cap, checkMode, wrap, ov);
  ov.classList.toggle("chk", !!checkMode);
  ov.classList.toggle("shm", p.sheetMode);
  loadSheets(p);
  p.el.dots.forEach((dot, i) => bindDot(p, dot, i));
  p.el.lengths.forEach(b => bindLength(p, b));
  p.el.typed.oninput = () => drawPicker(p);
  p.el.find.onclick = () => autoFind(p);
  bindClose(p);
  p.el.save.onclick = () => save(p);
  p.el.save.textContent = checkMode ? t("Done", "हो गया") : t("Save scale", "स्केल सहेजें");
  wrap.classList.add("spm");
  document.body.style.overflow = "hidden";
  p.fit = fitNow(p);
  drawPicker(p);
  // opening the A4 sheet setting always looks for the sheet again (the dots go onto it); the old dots stay if it is
  // not found
  if (p.sheetMode || (!cap.spPts && !checkMode)) autoFind(p);
}
