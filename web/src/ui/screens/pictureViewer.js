// @ts-nocheck
// A kept picture opened full screen.
import { toast } from "../../app/render.js";
import { state } from "../../app/state.js";
import { t } from "../../shared/i18n.js";
import { errText, logEvent } from "../../shared/log.js";
import { VDB, downloadMedia } from "../../storage/videoStore.js";
import { throwSumLines } from "../../tests/ball-throw/pictures.js";
import { broadSumLines } from "../../tests/broad-jump/pictures.js";
import { sumLines } from "../../tests/height/pictureLines.js";
import { shotHtml } from "../../tests/height/pictures.js";
import { situpsSumLines } from "../../tests/sit-ups/pictures.js";
import { jumpSumLines } from "../../tests/vertical-jump/pictures.js";
import { esc } from "../parts/html.js";

// Height: the picture with the head line, the ground line and the sheet, and the sum behind it, for checking by
// eye (src/tests/height/pictures.js)
async function openShot(key) {
  try {
    const rec = await VDB.get(key);
    if (!rec || !rec.blob || !rec.sum)
      return toast(t("This picture is not stored on this phone", "यह तस्वीर इस फ़ोन पर सहेजी नहीं है"));
    const box = document.createElement("div");
    const url = URL.createObjectURL(rec.blob);
    box.className = "shot";
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-modal", "true");
    box.setAttribute("aria-label", t("Check the lines", "रेखाएँ जाँचें"));
    box.innerHTML = shotHtml({
      lang: state.lang,
      lines: rec.sum.jump
        ? jumpSumLines(rec.sum, state.lang)
        : rec.sum.broad
          ? broadSumLines(rec.sum, state.lang)
          : rec.sum.throw
            ? throwSumLines(rec.sum, state.lang)
            : rec.sum.situps
              ? situpsSumLines(rec.sum, state.lang)
              : sumLines(rec.sum, state.lang),
      esc,
    });
    document.body.appendChild(box);
    const q = (/** @type {string} */ id) => /** @type {HTMLElement} */ (box.querySelector(id));
    const close = () => {
      box.remove();
      URL.revokeObjectURL(url);
      removeEventListener("popstate", close);
    };
    /** @type {HTMLImageElement} */ (q("#shotImg")).src = url;
    if (rec.sum.situps) q("#shotPic").classList.add("tall");
    q("#shotPic").onclick = () => q("#shotPic").classList.toggle("big");
    q("#shotClose").onclick = close;
    q("#shotSave").onclick = () => downloadMedia(key, "height_lines");
    addEventListener("popstate", close);
    q("#shotClose").focus();
  } catch (e) {
    logEvent("warn", "LINES_PICTURE_READ_FAILED", { message: errText(e) });
    toast(t("Could not read the stored file", "सहेजी फ़ाइल पढ़ी नहीं जा सकी"));
  }
}

export const bindShots = () =>
  document.querySelectorAll("[data-lines]").forEach(b => {
    /** @type {HTMLElement} */ (b).onclick = () => openShot(b.getAttribute("data-lines"));
  });
