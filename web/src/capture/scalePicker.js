// @ts-nocheck
// The screen where two dots are put on the ends of a thing of known length.
import { persist } from "../app/save.js";
import { state } from "../app/state.js";
import {
  frameSize as camFrameSize,
  frameSource as camSrcOf,
  layerBox,
  layerPoint,
  wrapPoint,
} from "../camera/camWorld.js";
import { cameraPitchUp } from "../camera/tilt.js";
import { t } from "../shared/i18n.js";
import { errText, logOnce } from "../shared/log.js";
import { agree } from "../vision/sheet/a4Detect.js";
import { findA4, sheetPlane } from "../vision/sheet/a4Find.js";
import { levelLengthCm } from "../vision/sheet/levelScale.js";
import { pickByOrder, pinned as a4Pinned } from "../vision/sheet/liveA4.js";
import {
  SCALE_PRESETS,
  clampToPicture,
  containFit,
  defaultHandles,
  loupeView,
  parseLengthCm,
  scaleFrom,
  toBox,
} from "../vision/sheet/scalePick.js";
import { saveCalib } from "./scale.js";
import { capHint } from "./screen.js";

// checkMode: the same two dots, but they only measure: the length between them in cm, from the scale that is
// saved. For checking the scale against a rod or a tape of known length.
export function openScalePicker(cap, checkMode = false) {
  const wrap = cap.videoEl.closest(".cam-wrap");
  const ov = document.getElementById("spOv");
  if (!wrap || !ov || !cap.frameW) return capHint(cap, t("The camera is not ready yet.", "कैमरा अभी तैयार नहीं है।"));
  const W = cap.frameW;
  const H = cap.frameH;
  const h = [document.getElementById("spH0"), document.getElementById("spH1")];
  const line = document.getElementById("spLine");
  const info = document.getElementById("spHelp");
  const save = document.getElementById("spSave");
  const loupe = document.getElementById("spLoupe");
  const lctx = loupe.getContext("2d");
  const seg = [...ov.querySelectorAll(".spseg button")];
  const other = document.getElementById("spOther");
  const len = document.getElementById("spLen");
  let pts = cap.spPts ? cap.spPts.map(p => ({ ...p })) : defaultHandles(W, H);
  let cm = SCALE_PRESETS[0].cm;
  let fit = containFit(layerBox(wrap).w, layerBox(wrap).h, W, H);
  let drag = -1;
  let start = null;
  let note = "";
  const lengthNow = () =>
    seg.find(b => b.getAttribute("aria-checked") === "true")?.dataset.len === "other" ? parseLengthCm(len.value) : cm;
  const cs = state.calib?.[cap.test.key];
  // Save waits until the dots were placed: found by the app, or moved by hand (default dots saved as they are gave
  // a scale of nonsense)
  let placed = !!cap.spPts;
  ov.classList.toggle("chk", !!checkMode);
  // Sheet mode (height, vertical jump, broad jump): the length is the A4 long side and nothing else, so no number
  // can be typed. The sheets the camera finds are marked with rings and a dot let go near a ring snaps onto it, so
  // a reflection beside the sheet is passed over by touching the right one.
  const sheetMode = cap.liveRef && !checkMode;
  ov.classList.toggle("shm", sheetMode);
  const SNAP = 0.03 * W;
  // the picker looks at the same size of picture as the live look (540 px, 960 for the broad jump: at the full 720
  // px the edge search missed a sheet the live look found); the sides are measured to a fraction of a pixel either
  // way. The edge search first, the others only if it finds nothing (all three took about 3 s a picture on a
  // phone)
  const FINE_W = Math.min(W, 540);
  /**
   * @type {Array<{kind: string, ends: Array<{x: number, y: number}>, corners: Array<{x: number, y: number}>,
   *   longPx: number, score: number}>}
   */ let cands = [];
  // the outline of the sheet the dots were put on by Find
  let chosen = /** @type {Array<{x: number, y: number}>|null} */ (null);
  function loadCands() {
    if (!sheetMode || !cap.videoEl.videoWidth) return;
    try {
      const cw = FINE_W;
      const ch = Math.round((cw * H) / W);
      const cv = document.createElement("canvas");
      cv.width = cw;
      cv.height = ch;
      const cx = cv.getContext("2d", { willReadFrequently: true });
      cx.drawImage(camSrcOf(cap.videoEl), 0, 0, cw, ch);
      const g = sheetPlane(cx.getImageData(0, 0, cw, ch).data, cw * ch);
      const k = W / cw;
      cands = findA4(g, cw, ch).map(c => ({
        kind: c.kind,
        longPx: c.longPx * k,
        score: c.score,
        ends: c.ends.map(e => ({ x: e.x * k, y: e.y * k })),
        corners: c.corners.map(e => ({ x: e.x * k, y: e.y * k })),
      }));
    } catch (err) {
      logOnce("warn", "SHEET_CANDIDATES_FAILED", { message: errText(err) });
    }
  }
  function snapTo(/** @type {{x: number, y: number}} */ p) {
    let best = null;
    let bd = SNAP;
    for (const c of cands)
      for (const e of c.ends) {
        const dd = Math.hypot(e.x - p.x, e.y - p.y);
        if (dd <= bd) {
          bd = dd;
          best = e;
        }
      }
    return best ? { x: best.x, y: best.y } : p;
  }
  loadCands();
  function draw() {
    const b = pts.map(p => toBox(p, fit));
    h.forEach((el, i) => {
      el.style.left = b[i].x + "px";
      el.style.top = b[i].y + "px";
      el.classList.toggle("on", i === drag);
    });
    line.setAttribute("x1", b[0].x);
    line.setAttribute("y1", b[0].y);
    line.setAttribute("x2", b[1].x);
    line.setAttribute("y2", b[1].y);
    {
      const cg = document.getElementById("spCands");
      if (cg)
        cg.innerHTML = sheetMode
          ? cands
              .map(
                c =>
                  `<polygon points="${c.corners
                    .map(e => {
                      const q = toBox(e, fit);
                      return q.x + "," + q.y;
                    })
                    .join(
                      " ",
                    )}" fill="none" stroke="#D97B4E" stroke-width="${chosen && c.corners === chosen ? 3 : 1.5}" stroke-dasharray="${chosen && c.corners === chosen ? "" : "5 4"}"/>`,
              )
              .join("") +
            cands
              .flatMap(c =>
                c.ends.map(e => {
                  const q = toBox(e, fit);
                  return `<circle cx="${q.x}" cy="${q.y}" r="9"/>`;
                }),
              )
              .join("")
          : "";
    }
    if (checkMode) {
      const px = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const pNow = cameraPitchUp();
      const lv =
        cs.method === "tape" && cs.ends && cs.pitchV === 3 && (cs.frameH || H) === H
          ? levelLengthCm(
              { refCm: cs.refCm, ends: cs.ends, rawPx: cs.refPx, pitch0: cs.pitch0 },
              pts[0],
              pts[1],
              pNow ?? NaN,
              W,
              H,
            )
          : null;
      const cmv = lv ?? px * cs.cmPerPx * ((cs.frameH || H) / H);
      // Numbers only, kept so a scale check can be read from the phone afterwards: the plain and the
      // tilt-corrected length, the tilt now and when the scale was set, the dots and the sheet.
      clearTimeout(window.__chkT); // written 0.6 s after the dots stop moving, so the final position is the one kept
      const row = {
        at: Date.now(),
        plain: Number((px * cs.cmPerPx * ((cs.frameH || H) / H)).toFixed(1)),
        corrected: lv === null ? null : Number(lv.toFixed(1)),
        pitchNow: pNow,
        pitch0: cs.pitch0 ?? null,
        refPx: Math.round(cs.refPx),
        refined: cs.refined || 0,
        ends: cs.ends,
        dots: pts.map(q => ({ x: Math.round(q.x), y: Math.round(q.y) })),
      };
      window.__chkT = setTimeout(() => {
        try {
          const g = JSON.parse(localStorage.getItem("bfa.checkLog") || "[]");
          g.push(row);
          localStorage.setItem("bfa.checkLog", JSON.stringify(g.slice(-30)));
        } catch (err) {
          logOnce("warn", "CHECK_LOG_FAILED", { message: errText(err) });
        }
      }, 600);
      save.disabled = false;
      info.className = "";
      info.textContent =
        t(`Length between the dots: ${cmv.toFixed(1)} cm`, `बिंदुओं के बीच की लंबाई: ${cmv.toFixed(1)} cm`) +
        " · " +
        (lv !== null
          ? t(`tilt ${pNow.toFixed(1)}° corrected`, `झुकाव ${pNow.toFixed(1)}° सुधारा गया`)
          : t("no tilt reading, not corrected", "झुकाव का रीडिंग नहीं, सुधार नहीं"));
      return;
    }
    const L = lengthNow();
    const r = L === null ? { ok: false, code: "BAD_LENGTH" } : scaleFrom(L, pts[0], pts[1], H);
    save.disabled = !r.ok || !placed;
    // What a phone at the set camera distance should give (the same optics as the estimate): a scale far from it
    // means the dots are probably not on the ends.
    const optics = ((state.cameraDistanceM || 2.5) * 100 * (H >= W ? 34.61 / 25.4 : 25.96 / 25.4)) / H;
    const far = r.ok && cap.test.key === "height" && Math.abs(r.px > 0 ? L / r.px / optics - 1 : 0) > 0.2;
    info.className = r.ok && !far ? "" : "bad";
    if (r.ok && !placed) {
      info.className = "";
      info.textContent = sheetMode
        ? t(
            "Drag the two dots to the two ends of the sheet. Or press Find the A4 sheet automatically. A yellow ring marks a sheet the camera found: drag a dot near it and it snaps on.",
            "दोनों बिंदुओं को शीट के दोनों सिरों पर खींचें, या A4 शीट अपने आप खोजें दबाएँ। पीली रिंग कैमरे को मिली शीट दिखाती है: बिंदु को उसके पास ले जाएँ, वह चिपक जाएगा।",
          )
        : t(
            "Drag the two dots to the two ends of the sheet, or press Find the A4 sheet automatically.",
            "दोनों बिंदुओं को शीट के दोनों सिरों पर खींचें, या A4 शीट अपने आप खोजें दबाएँ।",
          );
      return;
    }
    if (far) {
      info.textContent = t(
        `This scale is ${Math.round(100 * Math.abs(L / r.px / optics - 1))}% away from what a phone about ${(state.cameraDistanceM || 2.5).toFixed(1)} m from the wall gives. Check that the dots are on the two ends of the sheet.`,
        `यह स्केल उससे ${Math.round(100 * Math.abs(L / r.px / optics - 1))}% दूर है जो दीवार से लगभग ${(state.cameraDistanceM || 2.5).toFixed(1)} m दूर फ़ोन देता है। जाँचें कि बिंदु शीट के दोनों सिरों पर हैं।`,
      );
      return;
    }
    info.textContent = r.ok
      ? note || t("Drag the two dots to the two ends of the A4 sheet.", "दोनों बिंदुओं को A4 शीट के दोनों सिरों पर खींचें।")
      : r.code === "TOO_SHORT"
        ? t(
            `The dots are ${Math.round(r.px)} px apart; at least ${r.needPx} are needed. Put them on the very ends, or move the phone closer.`,
            `बिंदु ${Math.round(r.px)} px दूर हैं; कम से कम ${r.needPx} चाहिए। उन्हें बिल्कुल सिरों पर रखें, या फ़ोन पास लाएँ।`,
          )
        : t("Type a length from 5 to 300 cm.", "5 से 300 cm लिखें।");
  }
  function showLoupe() {
    if (drag < 0) {
      loupe.style.display = "none";
      return;
    }
    const b = toBox(pts[drag], fit);
    const v = loupeView(pts[drag], b, 112);
    const lp = wrapPoint({ x: v.cx, y: v.cy }, wrap);
    loupe.style.display = "block";
    loupe.style.left = lp.x + "px";
    loupe.style.top = lp.y + "px";
    lctx.drawImage(camSrcOf(cap.videoEl), v.sx, v.sy, v.sw, v.sh, 0, 0, 112, 112);
    lctx.strokeStyle = "#D97B4E";
    lctx.lineWidth = 1;
    lctx.beginPath();
    lctx.moveTo(56, 40);
    lctx.lineTo(56, 72);
    lctx.moveTo(40, 56);
    lctx.lineTo(72, 56);
    lctx.stroke();
  }
  h.forEach((el, i) => {
    el.onpointerdown = e => {
      placed = true;
      drag = i;
      start = { ...layerPoint(e.clientX, e.clientY, wrap), p: { ...pts[i] } };
      el.setPointerCapture(e.pointerId);
      e.preventDefault();
      draw();
      showLoupe();
    };
    el.onpointermove = e => {
      if (drag !== i || !start) return;
      const lp = layerPoint(e.clientX, e.clientY, wrap);
      pts[i] = clampToPicture(
        { x: start.p.x + (lp.x - start.x) / fit.s, y: start.p.y + (lp.y - start.y) / fit.s },
        W,
        H,
      );
      // only while the finger is moving the dot: it jumps onto the nearest found end, and stays where it is put if
      // none is near
      if (sheetMode) pts[i] = snapTo(pts[i]);
      draw();
      showLoupe();
    };
    el.onpointerup = el.onpointercancel = () => {
      drag = -1;
      start = null;
      draw();
      showLoupe();
    };
  });
  seg.forEach(
    b =>
      (b.onclick = () => {
        seg.forEach(x => x.setAttribute("aria-checked", String(x === b)));
        if (b.dataset.len === "other") {
          other.classList.add("on");
          len.focus();
        } else {
          other.classList.remove("on");
          cm = Number(b.dataset.len);
        }
        draw();
      }),
  );
  len.oninput = draw;
  // Automatic: the sheet is found in three pictures of the live camera (src/vision/sheet/a4Detect.js) and the dots are put
  // on its two ends; the assessor still checks them and presses Save. The phone is turned while the picker is
  // open: the picture is laid out again so the dots stay on the picture; if the camera's own picture turned too
  // (its size changed) the dots no longer mean anything, so the picker closes and says so.
  let resizeT = 0;
  function onResize() {
    clearTimeout(resizeT);
    resizeT = setTimeout(() => {
      if (!wrap.classList.contains("spm")) return;
      if (cap.videoEl.videoWidth && (camFrameSize(cap.videoEl).w !== W || camFrameSize(cap.videoEl).h !== H)) {
        close();
        capHint(
          cap,
          t("The picture turned. Open the A4 sheet setting again.", "तस्वीर घूम गई। A4 शीट की सेटिंग फिर से खोलें।"),
        );
        return;
      }
      fit = containFit(layerBox(wrap).w, layerBox(wrap).h, W, H);
      draw();
    }, 350);
  }
  window.addEventListener("resize", onResize);
  const find = document.getElementById("spFind");
  let finding = false;
  async function autoFind() {
    if (finding) return;
    finding = true;
    find.disabled = true;
    note = "";
    info.className = "";
    info.textContent = t("Looking for the sheet...", "शीट खोज रहे हैं...");
    const cw = FINE_W;
    const ch = Math.round((cw * H) / W);
    const cv = document.createElement("canvas");
    cv.width = cw;
    cv.height = ch;
    const cx = cv.getContext("2d", { willReadFrequently: true });
    const got = [];
    for (let k = 0; k < 3; k++) {
      cx.drawImage(camSrcOf(cap.videoEl), 0, 0, cw, ch);
      const g = sheetPlane(cx.getImageData(0, 0, cw, ch).data, cw * ch);
      const f = pickByOrder(
        findA4(g, cw, ch).map(c => ({
          ...c,
          mid: { x: (c.ends[0].x + c.ends[1].x) / 2, y: (c.ends[0].y + c.ends[1].y) / 2 },
        })),
      );
      if (f) got.push(f);
      await new Promise(res => setTimeout(res, 150));
    }
    let hit = got.length === 3 ? agree(got, cw) : null;
    if (!hit && cap.liveSt.lock)
      hit = {
        ends: cap.liveSt.lock.ends.map(p => ({ x: p.x / (W / cw), y: p.y / (W / cw) })),
        longPx: cap.liveSt.lock.px / (W / cw),
      }; // not confirmed in three pictures here, but the live look holds the sheet: the dots go onto it
    if (hit) {
      const k = W / cw;
      pts = hit.ends.map(p => clampToPicture({ x: p.x * k, y: p.y * k }, W, H));
      cm = SCALE_PRESETS[0].cm;
      seg.forEach((b, i) => b.setAttribute("aria-checked", String(i === 0)));
      other.classList.remove("on");
      placed = true;
      loadCands();
      {
        const hm = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
        const best = cands
          .slice()
          .sort(
            (a, b) =>
              Math.hypot((a.ends[0].x + a.ends[1].x) / 2 - hm.x, (a.ends[0].y + a.ends[1].y) / 2 - hm.y) -
              Math.hypot((b.ends[0].x + b.ends[1].x) / 2 - hm.x, (b.ends[0].y + b.ends[1].y) / 2 - hm.y),
          )[0];
        chosen = best ? best.corners : null;
      }
      note = t(
        "Found the sheet. Check that the dots are on its two ends, then Save.",
        "शीट मिल गई। देखें कि बिंदु उसके दोनों सिरों पर हैं, फिर सहेजें।",
      );
    } else
      note = t(
        "Could not find the sheet. Put the dots on its two ends by hand.",
        "शीट नहीं मिली। बिंदुओं को उसके दोनों सिरों पर हाथ से रखें।",
      );
    finding = false;
    find.disabled = false;
    draw();
  }
  find.onclick = autoFind;
  const close = () => {
    window.removeEventListener("resize", onResize);
    clearTimeout(resizeT);
    wrap.classList.remove("spm");
    document.body.style.overflow = "";
  };
  document.getElementById("spClose").onclick = document.getElementById("spCancel").onclick = close;
  save.onclick = () => {
    if (checkMode) return close();
    const L = lengthNow();
    if (L === null) return;
    const r = scaleFrom(L, pts[0], pts[1], H);
    if (!r.ok) return;
    cap.spPts = pts.map(p => ({ ...p }));
    state.lastRefCm = L;
    saveCalib(cap, "tape", L, r.px);
    if (sheetMode) {
      // the sheet the assessor chose is kept: the live look follows it and no other shape takes its place
      const m = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
      const kind = "upright";
      Object.assign(
        state.calib[cap.test.key],
        { live: true, pinned: true, a4Kind: kind, pitch0: null },
        chosen ? { corners: chosen } : {},
      );
      persist();
      cap.liveSt = a4Pinned({
        longPx: r.px,
        mid: m,
        ends: pts.map(q => ({ x: q.x, y: q.y })),
        kind: /** @type {"upright"} */ (kind),
      });
    }
    close();
  };
  save.textContent = checkMode ? t("Done", "हो गया") : t("Save scale", "स्केल सहेजें");
  wrap.classList.add("spm");
  document.body.style.overflow = "hidden";
  fit = containFit(layerBox(wrap).w, layerBox(wrap).h, W, H);
  draw();
  // opening the A4 sheet setting always looks for the sheet again (the dots go onto it); the old dots stay if it
  // is not found
  if (sheetMode || (!cap.spPts && !checkMode)) autoFind();
}
