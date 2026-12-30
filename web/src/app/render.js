// @ts-nocheck
// Draws the current page, and the short messages at the bottom.
import { renderCapture } from "../capture/capture.js";
import { shareModal } from "../report/saveFile.js";
import { t } from "../shared/i18n.js";
import { logEvent } from "../shared/log.js";
import { leave } from "../ui/motion/leave.js";
import { createPageMotion } from "../ui/motion/pages.js";
import { createProgress } from "../ui/motion/progress.js";
import { patch } from "../ui/motion/patch.js";
import { sv } from "../ui/parts/html.js";
import { ICON } from "../ui/parts/kit.js";
import { bindTestPage } from "../tests/shared/testPage.js";
import { bindAbout } from "../ui/screens/about.js";
import { bindConsent } from "../ui/screens/consent.js";
import { sheetHTML } from "../ui/screens/reportDetails.js";
import { bindSaved } from "../ui/screens/saved.js";
import { bindLight } from "../ui/screens/home.js";
import { sessionAskHtml } from "../ui/screens/sessionAsk.js";
import { bindCell, retakeSheetHtml } from "../ui/screens/testAttempts.js";
import { removeModal } from "./removeAthlete.js";
import { navStack, trail } from "./navigation.js";
import { consentBlockedMessage, consentBlocks } from "./roster.js";
import { persist } from "./save.js";
import { SCR } from "./screens.js";
import { state } from "./state.js";
import { tellBars } from "./systemBars.js";
import { VW, buildAth } from "./view.js";

// Shown until dismissed when results made before the attempt limit were recounted at load (see recountResults above).
function recountBanner() {
  return VW.recount
    ? `<div class="note am" role="status" id="recountNote" style="position:fixed;left:8px;right:8px;bottom:calc(76px + var(--sb, 0px));z-index:41;margin:0">${ICON.info}<span><b>${t(`${VW.recount} result(s) were recounted from the permitted attempts.`, `${VW.recount} नतीजे अनुमत प्रयासों से दोबारा गिने गए।`)}</b> ${t("An older version let more attempts count. Each such result is marked amber with the old and the new value; no attempt or video was deleted.", "पुराने संस्करण में अधिक प्रयास गिने जाते थे। ऐसा हर नतीजा पुराने और नए मान के साथ एम्बर चिह्नित है; कोई प्रयास या वीडियो हटाया नहीं गया।")}</span><button class="k-btn k-link" style="flex:0 0 auto;width:auto;min-height:40px;padding:4px 12px" data-act="recountok">${t("OK", "ठीक है")}</button></div>`
    : "";
}

function saveBanner() {
  return VW.saveFailed
    ? `<div class="note am" role="status" style="position:fixed;left:8px;right:8px;top:calc(8px + var(--st));z-index:41;margin:0;pointer-events:none">${ICON.info}<span><b>${t("Could not save on this phone: storage is full.", "इस फ़ोन पर सहेजा नहीं जा सका: स्टोरेज भरा है।")}</b> ${t("Free some space; nothing more is saved until then.", "जगह खाली करें; तब तक कुछ और सहेजा नहीं जाएगा।")}</span></div>`
    : "";
}

function applyTheme() {
  const dark = state.theme === "dark" || (state.theme === "auto" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  const meta = document.querySelector("meta[name=theme-color]");
  if (meta) meta.content = dark ? "#0E1218" : "#F2F3F5";
}

const progress = createProgress(document);
const motion = createPageMotion(document, window); // how everything moves: src/ui/motion/

// Pages whose buttons all go through data-act: drawn again in place, so a tick or a switch can move instead of
// jumping. The others have listeners of their own and are drawn new.
const PATCHED = [
  "home",
  "athletes",
  "setup",
  "reports",
  "settings",
  "session",
  "report",
  "roster",
  "register",
  "login",
];

let _drawn = "";

function modalHtml() {
  if (!VW.modal || VW.modal === "new") return ""; // "new" is drawn by the home page itself
  if (VW.modal === "again") return sessionAskHtml({ lang: state.lang });
  return shareModal(VW.modal === "shareall" ? "all" : "athlete");
}

export function render() {
  if (consentBlocks(state.route, state.athletes, state.selectedAthleteId)) {
    // fail closed: no result is entered for an athlete without a saved consent
    logEvent("warn", "CONSENT_MISSING_BLOCKED", {
      message: "a result screen was refused: the athlete has no saved consent",
      route: state.route,
    });
    state.route = "setup";
    VW.sheet = VW.modal = null;
    VW.toast = consentBlockedMessage(t);
    clearTimeout(toast.t);
    toast.t = setTimeout(hideToast, 2200);
  }
  persist();
  buildAth();
  applyTheme();
  navStack.sync();
  const root = document.getElementById("app");
  const cam = state.route === "capture";
  document.body.classList.toggle("cam", cam);
  document.body.style.overflow =
    VW.sheet || VW.modal || VW.rm != null || VW.retake || state.route === "saved" ? "hidden" : "";
  const drawn = motion.begin(root, {
    route: state.route,
    trail,
    over: [VW.sheet, VW.modal, VW.rm != null ? "rm" : "", VW.retake ? "retake" : ""].filter(Boolean).join(),
    toast: VW.toast || "",
  });
  if (cam) {
    _drawn = "";
    renderCapture(root);
    drawn();
    return;
  }
  const fn = SCR[state.route] || SCR.home;
  const html =
    fn() +
    (VW.sheet && state.route === "report" ? sheetHTML() : "") +
    modalHtml() +
    (VW.rm != null ? removeModal() : "") +
    (VW.retake && state.route === "cell" ? retakeSheetHtml() : "") +
    (VW.toast ? `<div class="toast" role="status">${VW.toast}</div>` : "") +
    saveBanner() +
    recountBanner();
  const arrived = _drawn !== state.route;
  if (!arrived && PATCHED.includes(state.route)) patch(root, html);
  else root.innerHTML = html;
  _drawn = state.route;
  document.getElementById("rotate").innerHTML =
    sv('<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>', 44, 1.6) +
    `<span>${t("Hold the phone upright", "फ़ोन को सीधा पकड़ें")}</span>`;
  bindLight();
  if (state.route === "cell") bindCell();
  if (state.route === "manual") bindTestPage(document); // Weight: its panel slides like that of the other tests
  if (state.route === "saved") bindSaved();
  if (!document.getElementById("splash")) tellBars(); // the edges of the page just drawn
  if (state.route === "consent") bindConsent();
  if (state.route === "about") bindAbout();
  drawn();
  progress(root, arrived);
}

// Takes only the message away: drawing the whole page again wiped a signature being drawn.
function hideToast() {
  VW.toast = null;
  const el = /** @type {HTMLElement|null} */ (document.querySelector("#app .toast"));
  if (el) leave(document, el);
}

export function toast(msg) {
  VW.toast = msg;
  render();
  clearTimeout(toast.t);
  toast.t = setTimeout(hideToast, 2200);
}
