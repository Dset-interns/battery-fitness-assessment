// @ts-nocheck
// The markup of the recording screen and its parts.
import { cellKey } from "../app/roster.js";
import { state } from "../app/state.js";
import { enableTiltSensor } from "../camera/tilt.js";
import { earlierCount } from "../scoring/newSession.js";
import { t } from "../shared/i18n.js";
import { THROW_PHASES } from "../tests/ball-throw/guide.js";
import { throwSetupHtml } from "../tests/ball-throw/setup.js";
import { BROAD_PHASES } from "../tests/broad-jump/guide.js";
import { bjumpSetupHtml } from "../tests/broad-jump/setup.js";
import { CAMERA_TESTS } from "../tests/cameraTests.js";
import { rowsSetupHtml } from "../tests/shared/rowsSetup.js";
import { reachSetupHtml } from "../tests/sit-reach/setup.js";
import { SITUPS_LIVE_HTML } from "../tests/sit-ups/liveWords.js";
import { PHASE_ORDER } from "../tests/vertical-jump/overlay.js";
import { esc } from "../ui/parts/html.js";
import { ICON } from "../ui/parts/kit.js";
import { SCALE_PRESETS } from "../vision/sheet/scalePick.js";
import { trackL } from "./trackLines.js";

export function drawCaptureScreen(cap) {
  const histNow = state.results[cellKey(cap.athlete.id, cap.test.key)]?.attemptsHistory || [];
  const attemptNow = histNow.length - earlierCount(histNow) + 1; // this assessment's own count
  cap.root.innerHTML = `
        <div class="scr gcam${cap.test.key === "vertical_jump" ? " vj" : ""}${cap.newCam ? " ht" : ""}${cap.isBroad || cap.isBall ? " bj" : ""}">
        <header class="bar dk"><button class="k-round" id="btnCancelCam" aria-label="${t("Close camera", "कैमरा बंद करें")}">${ICON.close}</button><h1>${state.lang === "hi" ? cap.test.nameHi : cap.test.nameEn}<small>${esc(cap.athlete.name)} · ${attemptNow > cap.test.attempts ? t("Extra attempt", "अतिरिक्त प्रयास") : t("Attempt", "प्रयास") + " " + attemptNow + (Number.isFinite(cap.permittedN) ? " " + t("of", "/") + " " + cap.permittedN : "")}</small></h1><button class="k-round" id="btnFlipCam" aria-label="${t("Flip camera", "कैमरा बदलें")}">${ICON.flip}</button></header>
        <main class="main" style="gap:14px">

        <div class="cam-wrap${cap.isBroad || cap.isBall || cap.isSprint ? " needls" : ""}">
          <div class="lswarn" role="alert">${t("Turn the phone sideways (landscape) and keep it on a stand", "फ़ोन को आड़ा (लैंडस्केप) करें और स्टैंड पर रखें")}</div>
          <video id="camVideo" playsinline muted autoplay poster="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"></video>${cap.newCam ? `<div class="hs-starting" aria-hidden="true"><span class="hs-spin"></span>${t("Starting the camera", "कैमरा चालू हो रहा है")}</div>` : ""}
          <div class="camworld">
          <canvas id="camCanvas"></canvas>
          ${cap.test.key === "height" ? `<div class="glh" id="glH" role="slider" aria-label="${t("Ground line", "ज़मीन की रेखा")}"><span>${t("Ground line · drag to the heels", "ज़मीन की रेखा · एड़ियों तक खींचें")}</span></div>` : ""}
          </div>
          <div class="capzone"><span class="zl" id="capZoneLbl"></span></div>
          <div class="sp" id="spOv" role="dialog" aria-modal="true" aria-label="${t("Set the scale", "स्केल तय करें")}">
            <div class="sptop"><button id="spClose" type="button"${cap.newCam ? ' class="k-round"' : ""} aria-label="${t("Close", "बंद करें")}">${cap.newCam ? ICON.back : "✕"}</button><div><b>${cap.liveRef ? t("Mark the A4 sheet", "A4 शीट चिह्नित करें") : t("Set the scale", "स्केल तय करें")}</b><span id="spHelp">${cap.liveRef ? t("Drag the two dots to the top and bottom ends of the sheet.", "दोनों बिंदुओं को शीट के ऊपर और नीचे के सिरों पर खींचें।") : t("Drag the two dots to the two ends of the A4 sheet or the tape.", "दोनों बिंदुओं को A4 शीट या टेप के दोनों सिरों पर खींचें।")}</span></div></div>
            <div class="camworld"><svg id="spSvg" aria-hidden="true"><g id="spCands"></g><line id="spLine" stroke="#D97B4E" stroke-width="2" stroke-dasharray="6 5"/></svg>
            <div class="sph" id="spH0" data-i="0"></div><div class="sph" id="spH1" data-i="1"></div></div>
            <canvas id="spLoupe" width="112" height="112"></canvas>
            <div class="spbot">
              <button id="spFind" type="button" class="spfind">${cap.newCam ? t("Find it for me", "मेरे लिए खोजें") : t("Find the A4 sheet automatically", "A4 शीट अपने आप खोजें")}</button>
              <div class="spseg" role="radiogroup" aria-label="${t("Known length", "ज्ञात लंबाई")}">${SCALE_PRESETS.map((q, i) => `<button type="button" role="radio" aria-checked="${i === 0}" data-len="${q.cm}"><b>${q.cm} cm</b>${state.lang === "hi" ? q.hi : q.en}</button>`).join("")}<button type="button" role="radio" aria-checked="false" data-len="other"><b>${t("Other", "अन्य")}</b>${t("tape, ruler", "टेप, रूलर")}</button></div>
              <label class="spother" id="spOther"><span>${t("Length in cm", "लंबाई cm में")}</span><input id="spLen" type="text" inputmode="decimal" value="${state.lastRefCm && !SCALE_PRESETS.some(q => q.cm === state.lastRefCm) ? state.lastRefCm : ""}"></label>
              <div class="spact"><button id="spCancel" type="button">${t("Cancel", "रद्द करें")}</button><button id="spSave" type="button">${cap.newCam ? t("Save", "सहेजें") : t("Save scale", "स्केल सहेजें")}</button></div>
            </div>
          </div>
          <div class="cam-hud-top">
            <span class="hud-pill" id="hudTimer">00:00 / min ${cap.test.minSec}s</span>
            <span class="hud-pill" id="hudTilt">-</span>
            <span class="hud-pill" id="hudFps">${t("Loading Pose AI...", "पोज़ AI लोड हो रहा है...")}</span>
          </div>
          <div class="hud-live-metric bad" id="hudMetric">
            <span id="hudMetricTitle"></span>
            <span id="hudMetricVal"></span>
          </div>
          <div class="jr" id="jrOv"><div class="jrtop"><b>${cap.test.key === "height" ? t("Heels and back touching the A4 wall", "एड़ियाँ और पीठ A4 वाली दीवार से सटी हों") : t("Ready to record", "रिकॉर्ड के लिए तैयार")}</b><span id="jrStatus">${cap.test.key === "vertical_jump" ? t("Stand in the picture, side-on to the wall", "फ़्रेम में आएँ, दीवार के बगल में") : cap.isBroad ? t("Stand side-on near one side of the picture, then press the red button", "तस्वीर के एक किनारे के पास बगल से खड़े हों, फिर लाल बटन दबाएँ") : cap.isBall ? t("Stand side-on near one edge, back to the free side, then press the red button", "एक किनारे के पास बगल से खड़े हों, पीठ खाली जगह की ओर, फिर लाल बटन दबाएँ") : t("Get in position, then press the red button", "अपनी जगह पर आएँ, फिर लाल बटन दबाएँ")}</span></div>
            <div class="jrbot"><button id="jrCancel" type="button"${cap.newCam ? ` class="k-round" aria-label="${t("Back", "वापस")}">${ICON.back}` : `>${t("Back", "वापस")}`}</button><button id="jrGo" type="button" aria-label="${t("Start recording", "रिकॉर्डिंग शुरू करें")}"></button><span></span></div></div>
          <div class="jg" id="jgOverlay" role="status" aria-live="polite">
            <div class="jgtop"><div class="jgstep" id="jgStep"></div><div class="jgtitle" id="jgTitle"></div><div class="jgsub" id="jgSub"></div><div class="jghint" id="jgHint"></div>${cap.test.key === "vertical_jump" ? `<div class="jgdots" id="jgDots">${PHASE_ORDER.map(() => "<i></i>").join("")}</div>` : cap.isBroad ? `<div class="jgdots" id="jgDots">${BROAD_PHASES.map(() => "<i></i>").join("")}</div>` : cap.isBall ? `<div class="jgdots" id="jgDots">${THROW_PHASES.map(() => "<i></i>").join("")}</div>` : ""}</div>
            <div class="jgmid">${cap.test.key === "sit_ups" ? SITUPS_LIVE_HTML : ""}<div class="jgtimer" id="jgTimer"></div><div class="jgbar" id="jgBar"><i id="jgBarFill"></i></div></div>
            <div class="jgbot"><button id="jgCancel" type="button"${cap.newCam ? ` class="k-round" aria-label="${t("Cancel the recording", "रिकॉर्डिंग रद्द करें")}">${ICON.close}` : `>${t("Cancel", "रद्द करें")}`}</button><button id="jgStop" type="button" aria-label="${t("Stop", "रोकें")}"></button><span></span></div>
          </div>
          <div class="cam-hud-bottom" id="hudLive">${t("Initializing MediaPipe Pose + Segmentation...", "MediaPipe पोज़ शुरू हो रहा है...")}</div>
        </div>

        ${cap.test.key === "sit_ups" ? `<div class="small" id="liveRepCount" role="status" aria-live="polite" style="font-weight:700"></div>` : ""}
        <div class="small" id="vidQuality" role="status" style="font-weight:700"></div>
        <div class="small" id="storageNote" role="status" style="font-weight:700"></div>
        <div class="k-card stack" id="declCard" style="gap:8px">
          <span class="eyebrow">${t("Authenticity declaration", "प्रामाणिकता घोषणा")}</span>
          <label class="chk"><input type="checkbox" id="declAth"><span>${cap.athlete.age < 18 ? t(`I, the parent or guardian of ${esc(cap.athlete.name)}, confirm that the recordings of this test are live, unedited attempts by ${esc(cap.athlete.name)} that follow the test procedure.`, `मैं, ${esc(cap.athlete.name)} का माता-पिता या अभिभावक, पुष्टि करता/करती हूँ कि इस टेस्ट की रिकॉर्डिंग ${esc(cap.athlete.name)} के सीधे, बिना संपादित प्रयास हैं और टेस्ट प्रक्रिया का पालन करते हैं।`) : t(`I, ${esc(cap.athlete.name)}, confirm that the recordings of this test are live, unedited attempts by me that follow the test procedure.`, `मैं, ${esc(cap.athlete.name)}, पुष्टि करता/करती हूँ कि इस टेस्ट की रिकॉर्डिंग मेरे सीधे, बिना संपादित प्रयास हैं और टेस्ट प्रक्रिया का पालन करते हैं।`)}</span></label>
          <label class="chk"><input type="checkbox" id="declCoach"><span>${t("I, the coach or assessor, confirm that I supervised these attempts and that the recordings are genuine and unaltered.", "मैं, कोच या मूल्यांकनकर्ता, पुष्टि करता/करती हूँ कि मैंने इन प्रयासों की निगरानी की और रिकॉर्डिंग असली और बिना बदलाव की हैं।")}</span></label>
          ${state.assessor.trim() ? "" : `<div class="field"><label for="declName">${t("Coach or assessor name", "कोच या मूल्यांकनकर्ता का नाम")}</label><input id="declName" data-f3="assessor" value="" autocomplete="name"></div>`}
          <span class="small" id="declHint" style="color:var(--amber)"></span>
        </div>

        <button class="k-btn k-main" id="btnRecToggle">${cap.test.key === "sit_ups" ? `▶ ${t("Start sit-ups (ready… go)", "सिट-अप शुरू करें (तैयार… शुरू)")}` : `● ${t("Start Recording Attempt", "प्रयास रिकॉर्डिंग शुरू करें")}`}</button>
        <button class="k-btn k-main" id="btnStartCapture" type="button">${ICON.camera}${t("Start capture", "कैप्चर शुरू करें")}</button>
        </main></div>
      `;

  // the set-up screen with the test's own rows (src/tests/shared/rowsSetup.js); its buttons are wired with the
  // lines below
  cap.rowsCfg = CAMERA_TESTS[cap.test.key] ? CAMERA_TESTS[cap.test.key].setup : null;
  if (cap.rowsCfg)
    document
      .querySelector(".cam-wrap")
      .insertAdjacentHTML("beforeend", rowsSetupHtml(state.lang, cap.rowsCfg, trackL(cap) || {}));
  if (cap.isBroad) document.querySelector(".cam-wrap").insertAdjacentHTML("beforeend", bjumpSetupHtml(state.lang));
  if (cap.isBall) document.querySelector(".cam-wrap").insertAdjacentHTML("beforeend", throwSetupHtml(state.lang));
  if (cap.test.key === "sit_and_reach")
    document.querySelector(".cam-wrap").insertAdjacentHTML("beforeend", reachSetupHtml(state.lang));
}

export function findCaptureParts(cap) {
  cap.videoEl = document.getElementById("camVideo");
  cap.canvasEl = document.getElementById("camCanvas");
  // the tilt is needed from the first picture (the scale remembers it), not only once a recording starts
  enableTiltSensor();
  cap.ctx = cap.canvasEl.getContext("2d");
  cap.hudTimer = document.getElementById("hudTimer");
  cap.hudTilt = document.getElementById("hudTilt");
  cap.hudFps = document.getElementById("hudFps");
  cap.hudMetric = document.getElementById("hudMetric");
  cap.hudMetricVal = document.getElementById("hudMetricVal");
  cap.hudLive = document.getElementById("hudLive");
  cap.btnRec = document.getElementById("btnRecToggle");
}

// A message on the capture screen itself (a toast would redraw the screen and restart the camera).
export function capHint(cap, msg) {
  const h = document.getElementById("declHint");
  if (h) h.textContent = msg;
}
