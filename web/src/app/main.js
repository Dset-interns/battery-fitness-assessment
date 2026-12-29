// @ts-nocheck
// Start: loads the saved state, listens to taps and typing, draws the first page.
import { t } from "../shared/i18n.js";
import { errText, logEvent, logOnce } from "../shared/log.js";
import { shrinkPhoto } from "../storage/videoStore.js";
import { SYNC_TICK_MS } from "../sync/schedule.js";
import { onlineAgain, scheduleSync, syncTick } from "../sync/syncNow.js";
import { bindPress } from "../ui/motion/press.js";
import { playStart } from "../ui/motion/start.js";
import { T } from "../ui/motion/tokens.js";
import { edgesNow } from "../ui/parts/edgeColours.js";
import { bindPickLists } from "../ui/parts/pickList.js";
import { ageRule, regOK } from "../ui/screens/register.js";
import { ACT } from "./actions.js";
import { goBack, navStack } from "./navigation.js";
import { checkOfflineReady } from "./offline.js";
import { recoverUnfinishedRecordings } from "./recover.js";
import { render, toast } from "./render.js";
import { persist } from "./save.js";
import { state } from "./state.js";
import { EDGE_LOOK_MS, _edgesAt, sendEdges, tellBars } from "./systemBars.js";
import { NB, VW } from "./view.js";

// Watches for the screen sliding sideways (zoomed, scrolled, or the camera screen scrolled inside itself). It puts
// the scroll back at once, and keeps the NUMBERS of the last 20 times in localStorage "bfa.shiftLog" (no picture,
// nothing about the athlete) so the cause can be read from the phone afterwards.
(function watchShift() {
  let last = "";
  setInterval(() => {
    try {
      const vv = window.visualViewport;
      const cw = document.querySelector(".cam-wrap");
      const r = cw ? cw.getBoundingClientRect() : null;
      const de = document.documentElement;
      if (window.scrollX !== 0) window.scrollTo(0, window.scrollY);
      if (cw && cw.scrollLeft !== 0) cw.scrollLeft = 0;
      const row = {
        vvl: vv ? Math.round(vv.offsetLeft) : 0,
        vvs: vv ? Math.round(vv.scale * 100) / 100 : 1,
        sx: Math.round(window.scrollX),
        sw: de.scrollWidth,
        iw: window.innerWidth,
        cwl: r ? Math.round(r.left) : null,
        wc: cw ? cw.className : null,
        cwsl: cw ? cw.scrollLeft : null,
        cls: document.body.className,
      };
      const full = !!(
        cw &&
        (cw.classList.contains("rd") || cw.classList.contains("fs") || cw.classList.contains("spm"))
      ); // only the full-screen camera must sit at the left edge; the card in the page is meant to be inset
      const bad = row.vvl !== 0 || row.vvs !== 1 || row.sx !== 0 || row.sw > row.iw + 1 || (full && row.cwl !== 0);
      const sig = bad ? JSON.stringify({ ...row, cls: "" }) : "";
      if (!bad || sig === last) {
        if (!bad) last = "";
        return;
      }
      last = sig;
      const wide = [...document.querySelectorAll("body *")].find(e => {
        const q = e.getBoundingClientRect();
        return q.width > 0 && q.right > row.iw + 1;
      });
      const log = JSON.parse(localStorage.getItem("bfa.shiftLog") || "[]");
      log.push({
        at: Date.now(),
        ...row,
        wide: wide ? `${wide.tagName}#${wide.id}.${String(wide.className).slice(0, 24)}` : null,
      });
      localStorage.setItem("bfa.shiftLog", JSON.stringify(log.slice(-20)));
    } catch (e) {
      void e; /* the watcher never stops the app */
    }
  }, 400);
})();

addEventListener("popstate", e => navStack.popped(e.state));

// Android's Back asks the page itself (WebAppActivity): the browser's history may skip a page nobody tapped on
window.appBack = goBack;

document.addEventListener(
  "toggle",
  e => {
    const d = /** @type {HTMLDetailsElement} */ (e.target);
    if (d.id === "regMore") VW.regMore = d.open;
  },
  true,
); // stays open when a choice inside it draws the page again

if (window.AndroidBridge)
  setInterval(() => {
    if (!document.hidden && !document.getElementById("splash") && performance.now() - _edgesAt > T.page)
      sendEdges(edgesNow(document));
  }, EDGE_LOOK_MS);

bindPickLists(document);
bindPress(document);

document.addEventListener("click", e => {
  const el = e.target.closest("[data-act]");
  if (!el || el.disabled) return;
  e.preventDefault();
  ACT[el.dataset.act] && ACT[el.dataset.act](el);
});

document.addEventListener("input", e => {
  const d = e.target.dataset || {};
  if (d.f) {
    VW.reg[d.f] =
      d.f === "age"
        ? e.target.value.replace(/\D/g, "").slice(0, 2)
        : d.f === "motherCm" || d.f === "fatherCm"
          ? e.target.value.replace(/\D/g, "").slice(0, 3)
          : e.target.value;
    if (d.f === "age") {
      const ar = document.getElementById("agerule");
      if (ar) ar.innerHTML = ageRule(VW.reg.age);
    }
    const b = document.getElementById("btnSaveAth");
    if (b) b.disabled = !regOK();
  }
  if (d.f2)
    VW.entry[d.f2] = d.f2 === "val" ? e.target.value.replace(/[^0-9.,]/g, "") : e.target.value.replace(/\D/g, "");
  if (d.f5) {
    state.sync[d.f5] = e.target.value;
    persist();
  }
  if (d.f3) {
    state[d.f3] = e.target.value;
    persist();
    if (d.f3 === "assessor") {
      const lb = document.getElementById("btnLogin");
      if (lb) lb.disabled = !e.target.value.trim();
    }
  }
});

document.addEventListener("change", async e => {
  if (e.target.dataset && e.target.dataset.f5b) {
    state.sync[e.target.dataset.f5b] = e.target.checked;
    persist();
    return;
  }
  if (e.target.id !== "inp-photo" || !e.target.files || !e.target.files[0]) return;
  try {
    const { blob, state: photoState } = await shrinkPhoto(e.target.files[0]);
    if (photoState !== "ok") logEvent("warn", "WEIGHT_PHOTO_SIZE", { state: photoState, bytes: blob.size });
    if (photoState === "under")
      toast(
        t(
          "The photo is small. Check that the number on the scale can be read in it.",
          "फोटो छोटी है। जाँचें कि तराज़ू का अंक उसमें पढ़ा जा सकता है।",
        ),
      );
    if (VW.entry.photoUrl) URL.revokeObjectURL(VW.entry.photoUrl);
    VW.entry.photoBlob = blob;
    VW.entry.photoUrl = URL.createObjectURL(blob);
    render();
  } catch {
    toast(t("Could not read that photo, try again", "वह फोटो पढ़ी नहीं जा सकी, फिर कोशिश करें"));
  }
});

document.addEventListener("keydown", e => {
  if (e.key === "Escape" && (VW.sheet || VW.modal)) goBack();
});

matchMedia("(prefers-color-scheme: dark)").addEventListener(
  "change",
  () => state.theme === "auto" && state.route !== "capture" && render(),
);

window.addEventListener("afterprint", () => {
  const pr = document.getElementById("print-root");
  if (pr) pr.innerHTML = "";
});

render();

window.addEventListener("online", onlineAgain);

setInterval(syncTick, SYNC_TICK_MS);

scheduleSync(8_000); // at the start: whatever was left unsent last time

recoverUnfinishedRecordings();

// Offline support: HTTPS or localhost only; a certificate the browser does not trust cannot register a service worker.
(function () {
  const check = () =>
    checkOfflineReady().then(v => {
      if (v !== VW.offlineReady) {
        VW.offlineReady = v;
        if (state.route === "home" || state.route === "settings") render();
      }
    });
  if (NB) {
    VW.offlineReady = true;
    return;
  }
  if (
    !("serviceWorker" in navigator) ||
    !(location.protocol === "https:" || /^(localhost|127\.0\.0\.1)$/.test(location.hostname))
  )
    return;
  navigator.serviceWorker
    .register("sw.js")
    .then(() => {
      check();
      setTimeout(check, 4000);
      setTimeout(check, 15000);
    })
    .catch(e => logEvent("error", "SW_REGISTER_FAILED", { message: errText(e) }));
})();

// Launch splash: SAI mark first, then the opening page. Once per app launch; tap to skip.
(function () {
  const sp = document.getElementById("splash");
  if (!sp) return;
  let seen = false;
  try {
    seen = sessionStorage.getItem("bfa_splash") === "1";
  } catch (e) {
    logOnce("info", "SPLASH_STORAGE_READ_FAILED", { message: errText(e) });
  }
  if (seen) {
    sp.remove();
    tellBars();
    return;
  }
  try {
    sessionStorage.setItem("bfa_splash", "1");
  } catch (e) {
    logOnce("info", "SPLASH_STORAGE_WRITE_FAILED", { message: errText(e) });
  }
  playStart(document, tellBars);
})();
