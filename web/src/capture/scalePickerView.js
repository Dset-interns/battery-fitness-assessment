// @ts-nocheck
// The A4 picker: draws the two dots, the line, the found sheets, the magnifier and the words under them.
import { state } from "../app/state.js";
import { frameSource as camSrcOf, wrapPoint } from "../camera/camWorld.js";
import { t } from "../shared/i18n.js";
import { loupeView, scaleFrom, toBox } from "../vision/sheet/scalePick.js";
import { showCheckedLength } from "./scaleCheck.js";

const LOUPE_PX = 112;
/** Height: a scale this far (share) from what the camera distance should give is probably set on the wrong thing. */
const FAR_SHARE = 0.2;

/** What a phone at the set camera distance should give, cm per pixel (the same optics as the estimate). */
const expectedScale = (W, H) => ((state.cameraDistanceM || 2.5) * 100 * (H >= W ? 34.61 / 25.4 : 25.96 / 25.4)) / H;

function drawDots(p) {
  const b = p.pts.map(q => toBox(q, p.fit));
  p.el.dots.forEach((dot, i) => {
    dot.style.left = b[i].x + "px";
    dot.style.top = b[i].y + "px";
    dot.classList.toggle("on", i === p.drag);
  });
  p.el.line.setAttribute("x1", b[0].x);
  p.el.line.setAttribute("y1", b[0].y);
  p.el.line.setAttribute("x2", b[1].x);
  p.el.line.setAttribute("y2", b[1].y);
}

function sheetOutline(p, corners) {
  const points = corners.map(c => toBox(c, p.fit)).map(q => q.x + "," + q.y);
  const [width, dash] = p.chosen && corners === p.chosen ? [3, ""] : [1.5, "5 4"];
  const line = `stroke="#D97B4E" stroke-width="${width}" stroke-dasharray="${dash}"`;
  return `<polygon points="${points.join(" ")}" fill="none" ${line}/>`;
}

function drawSheets(p) {
  if (!p.el.sheets) return;
  const outlines = p.sheets.map(s => sheetOutline(p, s.corners));
  const rings = p.sheets
    .flatMap(s => s.ends.map(e => toBox(e, p.fit)))
    .map(q => `<circle cx="${q.x}" cy="${q.y}" r="9"/>`);
  p.el.sheets.innerHTML = p.sheetMode ? [...outlines, ...rings].join("") : "";
}

function placeText(sheetMode) {
  return sheetMode
    ? t(
        "Drag the two dots to the two ends of the sheet. Or press Find the A4 sheet automatically. A yellow ring marks a sheet the camera found: drag a dot near it and it snaps on.",
        "दोनों बिंदुओं को शीट के दोनों सिरों पर खींचें, या A4 शीट अपने आप खोजें दबाएँ। पीली रिंग कैमरे को मिली शीट दिखाती है: बिंदु को उसके पास ले जाएँ, वह चिपक जाएगा।",
      )
    : t(
        "Drag the two dots to the two ends of the sheet, or press Find the A4 sheet automatically.",
        "दोनों बिंदुओं को शीट के दोनों सिरों पर खींचें, या A4 शीट अपने आप खोजें दबाएँ।",
      );
}

function farText(off) {
  const pct = Math.round(100 * Math.abs(off));
  const m = (state.cameraDistanceM || 2.5).toFixed(1);
  return t(
    `This scale is ${pct}% away from what a phone about ${m} m from the wall gives. Check that the dots are on the two ends of the sheet.`,
    `यह स्केल उससे ${pct}% दूर है जो दीवार से लगभग ${m} m दूर फ़ोन देता है। जाँचें कि बिंदु शीट के दोनों सिरों पर हैं।`,
  );
}

function badText(r) {
  if (r.code !== "TOO_SHORT") return t("Type a length from 5 to 300 cm.", "5 से 300 cm लिखें।");
  return t(
    `The dots are ${Math.round(r.px)} px apart; at least ${r.needPx} are needed. Put them on the very ends, or move the phone closer.`,
    `बिंदु ${Math.round(r.px)} px दूर हैं; कम से कम ${r.needPx} चाहिए। उन्हें बिल्कुल सिरों पर रखें, या फ़ोन पास लाएँ।`,
  );
}

/** Whether the dots can be saved, and what is still wrong with them. */
function showScale(p) {
  const L = p.length();
  const r = L === null ? { ok: false, code: "BAD_LENGTH" } : scaleFrom(L, p.pts[0], p.pts[1], p.H);
  const { save, info } = p.el;
  save.disabled = !r.ok || !p.placed;
  const off = r.ok && r.px > 0 ? L / r.px / expectedScale(p.W, p.H) - 1 : 0;
  const far = r.ok && p.cap.test.key === "height" && Math.abs(off) > FAR_SHARE;
  info.className = r.ok && (!far || !p.placed) ? "" : "bad";
  if (!r.ok) info.textContent = badText(r);
  else if (!p.placed) info.textContent = placeText(p.sheetMode);
  else if (far) info.textContent = farText(off);
  else
    info.textContent =
      p.note || t("Drag the two dots to the two ends of the A4 sheet.", "दोनों बिंदुओं को A4 शीट के दोनों सिरों पर खींचें।");
}

export function drawPicker(p) {
  drawDots(p);
  drawSheets(p);
  if (p.checkMode) showCheckedLength(p);
  else showScale(p);
}

/** The magnifier over the finger, with a cross on the exact place. */
export function showLoupe(p) {
  const { loupe } = p.el;
  if (p.drag < 0) {
    loupe.style.display = "none";
    return;
  }
  const v = loupeView(p.pts[p.drag], toBox(p.pts[p.drag], p.fit), LOUPE_PX);
  const at = wrapPoint({ x: v.cx, y: v.cy }, p.wrap);
  loupe.style.display = "block";
  loupe.style.left = at.x + "px";
  loupe.style.top = at.y + "px";
  const ctx = loupe.getContext("2d");
  ctx.drawImage(camSrcOf(p.cap.videoEl), v.sx, v.sy, v.sw, v.sh, 0, 0, LOUPE_PX, LOUPE_PX);
  ctx.strokeStyle = "#D97B4E";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(56, 40);
  ctx.lineTo(56, 72);
  ctx.moveTo(40, 56);
  ctx.lineTo(72, 56);
  ctx.stroke();
}
