// @ts-nocheck
// The consent page: items, signature, saving.
import { toast } from "../../app/render.js";
import { persist } from "../../app/save.js";
import { state } from "../../app/state.js";
import { VW } from "../../app/view.js";
import { participantCode } from "../../report/pilotCsv.js";
import { t } from "../../shared/i18n.js";
import { errText, logEvent } from "../../shared/log.js";
import { VDB } from "../../storage/videoStore.js";
import { barH, esc } from "../parts/html.js";
import { ICON } from "../parts/kit.js";

// Records a consent on the athlete and saves it. When the save fails the athlete is put back as it was (the
// earlier consent, or none, and the parents' heights that "no parent height" would have cleared), so recording
// stays blocked: eligibleAthletes (setup count and startsession), pickNeedsConsent and athletesToSync all read
// a.consent, and consentBlocks stops the cell, manual and capture screens. Returns true when saved. The caller
// removes the stored signature image when it returns false.
export function recordConsent(a, consent, clearParentHeights) {
  const had = Object.prototype.hasOwnProperty.call(a, "consent");
  const before = {
    consent: a.consent,
    motherCm: a.motherCm,
    motherSrc: a.motherSrc,
    fatherCm: a.fatherCm,
    fatherSrc: a.fatherSrc,
  };
  a.consent = consent;
  if (clearParentHeights) {
    a.motherCm = null;
    a.motherSrc = "";
    a.fatherCm = null;
    a.fatherSrc = "";
  }
  if (persist()) return true;
  if (had) a.consent = before.consent;
  else delete a.consent;
  a.motherCm = before.motherCm;
  a.motherSrc = before.motherSrc;
  a.fatherCm = before.fatherCm;
  a.fatherSrc = before.fatherSrc;
  logEvent("error", "CONSENT_NOT_SAVED", { message: "the state could not be saved" }); // no name or signer in the log
  toast(
    t(
      "The consent could not be saved on this phone (storage is full). It is not recorded, so this athlete cannot be assessed yet; free some space and sign again.",
      "सहमति इस फ़ोन पर सहेजी नहीं जा सकी (स्टोरेज भरा है)। यह दर्ज नहीं हुई, इसलिए इस एथलीट का आकलन अभी नहीं हो सकता; जगह खाली करें और फिर हस्ताक्षर करें।",
    ),
  );
  return false;
}

// Removes the signature image of a consent that was not saved. A failure is logged (no personal data) and does not
// stop the caller: the image is then an orphan, which removeAthlete / VDB.removeFor(athleteId) deletes later
// (known limit, docs/history/reviews/consent-save/01-developer.md).
export async function discardUnsavedSignature(sigKey) {
  try {
    await VDB.del(sigKey);
  } catch (e) {
    logEvent("error", "CONSENT_SIGNATURE_CLEANUP_FAILED", { message: errText(e) });
  }
}

// ---- Consent (rulings C06, C10, C35) ---------------------------------------------------
// DRAFT WORDING: for review by the programme's legal and data-protection owners before use.
// 2: wording of the video and data items corrected to match behaviour, and the optional location item added
export const CONSENT_V = 2;

export const consentItems = a => [
  {
    k: "assess",
    req: true,
    en: `${esc(a.name)} may take part in the SAI Battery Fitness Assessment (ten physical fitness tests) and the results may be recorded.`,
    hi: `${esc(a.name)} SAI बैटरी फिटनेस मूल्यांकन (दस शारीरिक फिटनेस टेस्ट) में भाग ले सकता/सकती है और परिणाम दर्ज किए जा सकते हैं।`,
  },
  {
    k: "video",
    req: true,
    en: "Each test attempt is recorded on video on the assessor's phone, and the weight display may be photographed. The video is analysed on that phone and kept there for audit for the period set by SAI's service level agreement. It stays on that phone unless the assessor chooses to upload it to the SAI or NeGD servers. It is never sent to a commercial cloud service.",
    hi: "हर टेस्ट प्रयास का वीडियो मूल्यांकनकर्ता के फ़ोन पर रिकॉर्ड होता है, और वज़न के डिस्प्ले की फोटो ली जा सकती है। वीडियो उसी फ़ोन पर जाँचा जाता है और SAI के सेवा समझौते में तय अवधि तक ऑडिट के लिए वहीं रखा जाता है। जब तक मूल्यांकनकर्ता उसे SAI या NeGD सर्वर पर अपलोड करना न चुने, वह उसी फ़ोन पर रहता है। उसे किसी व्यावसायिक क्लाउड सेवा को कभी नहीं भेजा जाता।",
  },
  {
    k: "data",
    req: true,
    en: "Name, age, gender, school, programme ID, test results and this signed consent may be sent to the programme's secure server (SAI and NeGD). There the identifying details are kept apart from the de-identified data used for analysis. Results may also be shared with the athlete, guardian and school.",
    hi: "नाम, आयु, लिंग, स्कूल, कार्यक्रम ID, टेस्ट परिणाम और यह हस्ताक्षरित सहमति कार्यक्रम के सुरक्षित सर्वर (SAI और NeGD) को भेजी जा सकती है। वहाँ पहचान संबंधी विवरण विश्लेषण के लिए उपयोग होने वाले पहचान-रहित डेटा से अलग रखे जाते हैं। परिणाम एथलीट, अभिभावक और स्कूल के साथ भी साझा किए जा सकते हैं।",
  },
  {
    k: "parentHeight",
    req: false,
    en: "Optional: the heights of the biological mother and father may be recorded, only as an indicative input for estimating expected adult height. If this is not ticked, any parental height already entered is removed.",
    hi: "वैकल्पिक: जैविक माँ और पिता की ऊँचाई केवल वयस्क ऊँचाई के संकेतात्मक अनुमान के लिए दर्ज की जा सकती है। टिक न करने पर पहले दर्ज माता-पिता की ऊँचाई हटा दी जाएगी।",
  },
  {
    k: "location",
    req: false,
    en: "Optional: the phone's location (GPS) at the time of each test recording may be saved with the video, to show where the test was done. It is kept with the video on the assessor's phone for the same audit period, and goes to SAI and NeGD only if the video is uploaded. If this is not ticked, or the location is not available, the test goes on and the record says that no location was saved.",
    hi: "वैकल्पिक: हर टेस्ट रिकॉर्डिंग के समय फ़ोन की लोकेशन (GPS) वीडियो के साथ सहेजी जा सकती है, ताकि पता रहे कि टेस्ट कहाँ हुआ। यह उसी ऑडिट अवधि तक वीडियो के साथ मूल्यांकनकर्ता के फ़ोन पर रहती है, और SAI व NeGD को तभी जाती है जब वीडियो अपलोड किया जाए। टिक न करने पर, या लोकेशन उपलब्ध न होने पर, टेस्ट चलता रहता है और रिकॉर्ड में लिखा जाता है कि लोकेशन सहेजी नहीं गई।",
  },
];

export const relLabel = r =>
  r === "parent" ? t("Parent", "माता-पिता") : r === "guardian" ? t("Guardian", "अभिभावक") : t("Self", "स्वयं");

export function consentScreen() {
  const a = state.athletes.find(x => x.id === state.selectedAthleteId) || state.athletes[0];
  const minor = a.age < 18;
  const back = VW.consentReturn || "setup";
  if (a.consent && !(VW.consent && VW.consent.resign)) {
    const c = a.consent;
    return `<div class="scr pg sn">${barH(t("Consent", "सहमति"), `${esc(a.name)} · ${participantCode(a.id)}`)}
<main class="main">
 <div class="note gr" style="align-items:center"><span class="okdot" style="flex:none;animation:none">${ICON.tick}</span><span><b>${t("Consent recorded", "सहमति दर्ज")}</b> · ${esc(c.signer)} (${relLabel(c.rel)}) · ${new Date(c.at).toLocaleDateString(state.lang === "hi" ? "hi-IN" : "en-IN", { day: "numeric", month: "short", year: "numeric" })}</span></div>
 <div class="k-card k-lines">${consentItems(a)
   .map(
     it =>
       `<div class="k-row" style="align-items:flex-start;padding-top:12px;padding-bottom:12px"><span style="color:${c.items[it.k] ? "var(--green)" : "var(--k-grey)"}">${c.items[it.k] ? ICON.tick : ICON.close}</span><span class="grow small" style="color:var(--k-ink)">${t(it.en, it.hi)}</span></div>`,
   )
   .join("")}</div>
 <button class="k-btn k-plain" data-act="consentpdf">${ICON.dl}${t("Download consent form (PDF)", "सहमति फ़ॉर्म (PDF) डाउनलोड")}</button>
 <button class="k-btn k-link" data-act="consentresign">${t("Sign again", "फिर से हस्ताक्षर")}</button>
</main>
<div class="k-bar k-fix k-duo"><button class="k-btn k-main" data-act="go" data-s="${back}">${t("Continue", "आगे बढ़ें")}</button></div></div>`;
  }
  const C =
    VW.consent && VW.consent.aid === a.id
      ? VW.consent
      : (VW.consent = {
          aid: a.id,
          assess: false,
          video: false,
          data: false,
          parentHeight: false,
          location: false,
          signer: minor ? "" : a.name,
          rel: minor ? "parent" : "self",
          drawn: false,
          resign: !!a.consent,
        });
  const rels = minor ? ["parent", "guardian"] : ["self"];
  return `<div class="scr pg sn">${barH(t("Consent", "सहमति"), `${esc(a.name)} · ${participantCode(a.id)}`)}
<main class="main">
 <div class="note">${ICON.shield}<span>${minor ? t(`${esc(a.name)} is under 18, so a parent or guardian must read and sign.`, `${esc(a.name)} 18 वर्ष से कम है, इसलिए माता-पिता या अभिभावक को पढ़कर हस्ताक्षर करना होगा।`) : t("Please read each statement, tick to agree and sign below.", "कृपया हर कथन पढ़ें, सहमति के लिए टिक करें और नीचे हस्ताक्षर करें।")}</span></div>
 <div class="k-card cons-p">${consentItems(a)
   .map(
     it =>
       `<label class="chk"><input type="checkbox" data-ck="${it.k}" ${C[it.k] ? "checked" : ""}><span>${t(it.en, it.hi)}</span></label>`,
   )
   .join("")}
  <span class="small">${t("Consent can be withdrawn at any time by telling the assessor or the school. Data is handled under SAI's data-protection procedures.", "सहमति किसी भी समय मूल्यांकनकर्ता या स्कूल को बताकर वापस ली जा सकती है। डेटा SAI की डेटा-सुरक्षा प्रक्रियाओं के अनुसार संभाला जाता है।")}</span></div>
 <div class="field"><label for="cn-name">${minor ? t("Name of parent or guardian", "माता-पिता या अभिभावक का नाम") : t("Name", "नाम")}</label><input id="cn-name" value="${esc(C.signer)}" autocomplete="name"></div>
 ${minor ? `<div class="field"><span class="lab">${t("Relationship to the athlete", "एथलीट से संबंध")}</span><div class="seg">${rels.map(r => `<button data-rel="${r}" aria-pressed="${C.rel === r}">${relLabel(r)}</button>`).join("")}</div></div>` : ""}
 <div class="field"><span class="lab">${t("Signature", "हस्ताक्षर")}</span><canvas id="sigpad" class="sigpad" aria-label="${t("Signature area", "हस्ताक्षर क्षेत्र")}"></canvas>
  <div class="row" style="justify-content:space-between"><span class="hint">${t("Sign with a finger", "उँगली से हस्ताक्षर करें")}</span><button class="k-btn k-link" id="sigClear" aria-label="${t("Clear the signature and sign again", "हस्ताक्षर मिटाकर फिर से करें")}" style="flex:0 0 auto;width:auto;min-height:40px">${t("Clear and sign again", "मिटाकर फिर से करें")}</button></div></div>
 <span class="small" id="consHint" style="color:var(--amber)"></span>
</main>
<div class="k-bar k-fix k-duo"><button class="k-btn k-main" id="btnConsent" data-act="consentsave" disabled>${t("Agree and sign", "सहमत हूँ और हस्ताक्षर करता/करती हूँ")}</button></div></div>`;
}

export function bindConsent() {
  const cv = document.getElementById("sigpad");
  if (!cv) return;
  const C = VW.consent;
  const a = state.athletes.find(x => x.id === C.aid);
  const minor = a.age < 18;
  C.drawn = false; // a freshly drawn pad is empty, so it is not signed
  const dpr = window.devicePixelRatio || 1;
  const r = cv.getBoundingClientRect();
  cv.width = Math.round(r.width * dpr);
  cv.height = Math.round(r.height * dpr);
  const g = cv.getContext("2d");
  g.scale(dpr, dpr);
  g.lineWidth = 2.4;
  g.lineCap = "round";
  g.lineJoin = "round";
  g.strokeStyle = "#111318";
  g.fillStyle = "#111318";
  const btn = document.getElementById("btnConsent");
  const hint = document.getElementById("consHint");
  const ok = () =>
    C.assess &&
    C.video &&
    C.data &&
    C.signer.trim().length >= 2 &&
    C.drawn &&
    (!minor || C.rel === "parent" || C.rel === "guardian");
  const sync = () => {
    btn.disabled = !ok();
    hint.textContent = ok()
      ? ""
      : t(
          "Tick the three required statements, enter the name and sign to continue.",
          "आगे बढ़ने के लिए तीनों आवश्यक कथनों पर टिक करें, नाम लिखें और हस्ताक्षर करें।",
        );
  };
  document.querySelectorAll("[data-ck]").forEach(
    el =>
      (el.onchange = () => {
        C[el.dataset.ck] = el.checked;
        sync();
      }),
  );
  document.getElementById("cn-name").oninput = e => {
    C.signer = e.target.value;
    sync();
  };
  document.querySelectorAll("[data-rel]").forEach(
    el =>
      (el.onclick = () => {
        C.rel = el.dataset.rel;
        document.querySelectorAll("[data-rel]").forEach(b => b.setAttribute("aria-pressed", String(b === el)));
        sync();
      }),
  );
  let down = false;
  let last = null;
  const pos = e => {
    const b = cv.getBoundingClientRect();
    return { x: e.clientX - b.left, y: e.clientY - b.top };
  };
  cv.onpointerdown = e => {
    e.preventDefault();
    cv.setPointerCapture(e.pointerId);
    down = true;
    last = pos(e);
    g.beginPath();
    g.arc(last.x, last.y, 1.2, 0, 6.3);
    g.fill();
  };
  cv.onpointermove = e => {
    if (!down) return;
    const p = pos(e);
    g.beginPath();
    g.moveTo(last.x, last.y);
    g.lineTo(p.x, p.y);
    g.stroke();
    last = p;
    if (!C.drawn) {
      C.drawn = true;
      sync();
    }
  };
  cv.onpointerup = cv.onpointercancel = () => {
    down = false;
  };
  document.getElementById("sigClear").onclick = () => {
    g.clearRect(0, 0, cv.width, cv.height);
    C.drawn = false;
    sync();
  };
  sync();
}
