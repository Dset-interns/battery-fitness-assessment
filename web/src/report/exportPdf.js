// @ts-nocheck
// Saves the report as a PDF file.
import { toast } from "../app/render.js";
import { athSummary, rosterAthletes, sessDate } from "../app/roster.js";
import { state } from "../app/state.js";
import { ATH, curA, setAth } from "../app/view.js";
import { t } from "../shared/i18n.js";
import { errText, logEvent } from "../shared/log.js";
import {
  MIN_INK_FRACTION,
  REPORT_DPI,
  REPORT_JPEG_QUALITY,
  inkFraction,
  pageFitScale,
  pageSvg,
  rasterSize,
  withTimeout,
} from "./pageSvg.js";
import { PdfError, buildPdf } from "./pdf.js";
import { participantCode } from "./pilotCsv.js";
import { pdfAthlete, pdfRoster, printPage } from "./printPages.js";
import { saveBinaryFile } from "./saveFile.js";

// ---- The report as a PDF file on the device (ruling C44 and the owner order of 9 Dec 2026)
// -------------------------------------------------------------- Each A4 page of the report is drawn to a canvas
// through an SVG foreignObject (so the engine's own fonts draw Hindi), saved as a JPEG and written into a PDF by
// src/report/pdf.js. Android app: NB.saveFile (Downloads). Elsewhere: a download. Any failure: a bilingual
// message, a structured log entry (stage and reason code, no personal data) and the old print screen. The PDF is
// raster: the text cannot be selected (docs/Known_Issues.md KI-020).
const imgDataCache = new Map();

async function dataUrlOf(src) {
  if (src.startsWith("data:")) return src;
  if (imgDataCache.has(src)) return imgDataCache.get(src);
  const res = await fetch(src);
  if (!res.ok) throw new Error("image not available: " + res.status);
  const blob = await res.blob();
  const url = await new Promise((ok, no) => {
    const fr = new FileReader();
    fr.onload = () => ok(String(fr.result));
    fr.onerror = () => no(fr.error || new Error("image not readable"));
    fr.readAsDataURL(blob);
  });
  imgDataCache.set(src, url);
  return url;
}

// The page's markup as well-formed XHTML (the SVG is an XML document), with every image inlined: an SVG drawn as
// an image may not load anything.
async function xhtmlOf(html) {
  const doc = new DOMParser().parseFromString(`<!doctype html><html><body>${html}</body></html>`, "text/html");
  for (const im of doc.body.querySelectorAll("img[src]"))
    im.setAttribute("src", await dataUrlOf(im.getAttribute("src")));
  const ser = new XMLSerializer();
  return Array.from(doc.body.childNodes)
    .map(n => ser.serializeToString(n))
    .join("");
}

// How far the page has to shrink so that nothing is cut off: the page is a fixed A4 box that hides what runs past
// it, and with long notes or a wider fallback font the content can be taller than the box. Measured in the live
// page (same CSS, same fonts); the rule is src/report/pageSvg.js pageFitScale.
async function fitScaleOf(html) {
  const host = document.createElement("div");
  host.style.cssText = "position:absolute;left:-20000px;top:0;visibility:hidden";
  host.innerHTML = html;
  document.body.appendChild(host);
  try {
    // the logos change the header's width, so measure after they are in
    await Promise.all(Array.from(host.querySelectorAll("img")).map(im => im.decode()));
    const pg = host.querySelector(".page");
    return pg ? pageFitScale(pg.scrollHeight, pg.clientHeight) : 1;
  } finally {
    host.remove();
  }
}

// One A4 page as JPEG bytes: REPORT_DPI dots per inch, quality REPORT_JPEG_QUALITY (src/report/pageSvg.js). Shrunk
// to fit if it is too tall.
async function rasterPage(html, css) {
  const scale = await fitScaleOf(html);
  if (scale === null) throw new PdfError("PDF_PAGE_TOO_LONG", "the page is too long to fit on A4");
  const img = new Image();
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(pageSvg(await xhtmlOf(html), css, scale));
  await img.decode();
  const { width, height } = rasterSize(REPORT_DPI);
  const cv = document.createElement("canvas");
  cv.width = width;
  cv.height = height;
  const g = cv.getContext("2d");
  g.fillStyle = "#fff";
  g.fillRect(0, 0, width, height);
  g.drawImage(img, 0, 0, width, height);
  // A white canvas must never be saved as a report: some WebViews draw nothing for an SVG foreignObject. Refused,
  // so the print screen opens instead.
  if (inkFraction(g.getImageData(0, 0, width, height).data) < MIN_INK_FRACTION)
    throw new PdfError("PDF_PAGE_BLANK", "the page image came out blank");
  const blob = await new Promise((ok, no) =>
    cv.toBlob(b => (b ? ok(b) : no(new Error("the canvas gave no image"))), "image/jpeg", REPORT_JPEG_QUALITY),
  );
  return { jpeg: new Uint8Array(await blob.arrayBuffer()), scale };
}

// one page draw; the whole report is 10 s for one athlete (owner order), so a single stage past it is a failure.
// Tune from the phones
const PDF_STAGE_TIMEOUT_MS = 10000;

let pdfBusy = false;

// k: "athlete" (the report on screen), "all" (every athlete and the roster page) or "roster". File names carry the
// participant code and the date, never a name.
export async function exportPdf(k) {
  if (pdfBusy) return;
  pdfBusy = true;
  const t0 = performance.now();
  let stage = "markup";
  let pages = [];
  try {
    const a = curA();
    const withResults = ATH.filter(x => athSummary(x).rec);
    const n = withResults.length;
    const inSession = new Set(rosterAthletes().map(x => x.id));
    const rosterOnly = (...no) => {
      const all = ATH;
      setAth(ATH.filter(x => inSession.has(x.id)));
      try {
        return pdfRoster(...no);
      } finally {
        setAth(all);
      }
    }; // the summary is of the session, whose date is on it
    pages =
      k === "roster"
        ? [pdfRoster()]
        : k === "all"
          ? withResults.map((x, i) => pdfAthlete(x, i + 1, n + 1)).concat(rosterOnly(n + 1, n + 1))
          : [pdfAthlete(a, 1, 1)];
    const fname =
      k === "roster"
        ? `roster_${sessDate()}.pdf`
        : k === "all"
          ? `report_all_${sessDate()}.pdf`
          : `report_${participantCode(a.id)}_${sessDate()}.pdf`;
    const title =
      k === "roster" ? t("Roster summary", "सूची सारांश") : t("Battery Fitness Report Card", "बैटरी फिटनेस रिपोर्ट कार्ड");
    toast(t("Making the PDF…", "PDF बन रही है…"));
    const css = [...document.styleSheets]
      .flatMap(sheet => [...sheet.cssRules])
      .map(rule => rule.cssText)
      .join("\n");
    const imgs = [];
    stage = "draw";
    for (const h of pages) imgs.push(await withTimeout(rasterPage(h, css), PDF_STAGE_TIMEOUT_MS, "PDF_STAGE_TIMEOUT"));
    stage = "pdf";
    const bytes = buildPdf(imgs, { title });
    stage = "save";
    saveBinaryFile(fname, "application/pdf", bytes);
    const ms = Math.round(performance.now() - t0);
    logEvent("info", "PDF_REPORT_SAVED", {
      pages: pages.length,
      bytes: bytes.length,
      ms,
      lang: state.lang,
      scales: imgs.map(x => x.scale),
    });
    const shrunk = imgs.filter(x => x.scale < 1);
    if (shrunk.length) logEvent("warn", "PDF_PAGE_SHRUNK", { pages: shrunk.length, scales: shrunk.map(x => x.scale) });
    toast(
      `${t("PDF saved", "PDF सहेजी गई")}: ${fname}${shrunk.length ? ` (${t("page reduced to fit", "पृष्ठ छोटा करके समाया गया")})` : ""}`,
    );
  } catch (e) {
    logEvent("error", "PDF_REPORT_FAILED", {
      stage,
      reason: e && e.code ? e.code : errText(e),
      ms: Math.round(performance.now() - t0),
    });
    toast(
      pages.length
        ? t(
            "Could not make the PDF. The print screen opens instead: choose Save as PDF.",
            "PDF नहीं बन सकी। प्रिंट स्क्रीन खुलेगी: PDF के रूप में सहेजें चुनें।",
          )
        : t("Could not make the PDF.", "PDF नहीं बन सकी।"),
    );
    if (pages.length) {
      document.getElementById("print-root").innerHTML = pages.join("");
      setTimeout(printPage, 50);
    }
  } finally {
    pdfBusy = false;
  }
}
