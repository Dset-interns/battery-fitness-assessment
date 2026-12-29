// @ts-nocheck
// The statements the assessor ticks before recording, and when Record may be pressed.
import { sessionStamp } from "../app/roster.js";
import { persist } from "../app/save.js";
import { state } from "../app/state.js";
import { VW } from "../app/view.js";
import { checkCameraSource } from "../integrity/cameraSource.js";
import { storageState } from "../protocol/storage.js";
import { checkVideo, videoAction } from "../protocol/videoQuality.js";
import { t } from "../shared/i18n.js";
import { errText, logEvent, logOnce } from "../shared/log.js";
import { trackL } from "./trackLines.js";

export function bindDeclarations(cap) {
  // Authenticity declaration (ruling C43): athlete (or guardian) and coach both confirm before recording, and the
  // declaration is stored with every clip. Owner decision 23 Dec 2026: ticked once per athlete per session, for
  // all the tests of that session.
  const dk = `${cap.athlete.id}:${sessionStamp()}`;
  cap.dst = (VW.decl = VW.decl || {})[dk] || (VW.decl[dk] = { ath: false, coach: false });
  cap.declAth = document.getElementById("declAth");
  cap.declCoach = document.getElementById("declCoach");
  cap.declAth.checked = cap.dst.ath;
  cap.declCoach.checked = cap.dst.coach;
  cap.camSource = checkCameraSource({}); // is the picture from the phone's own camera (src/integrity/cameraSource.js)
  cap.vq = checkVideo({}); // what the camera delivers (see readVideoQuality)
  // Room for one attempt: a recording that cannot be stored must not start (the video is stored before the result
  // is counted).
  (function checkStorage() {
    if (!(navigator.storage && navigator.storage.estimate)) return;
    if (navigator.storage.persist)
      navigator.storage.persist().catch(e => logOnce("info", "STORAGE_PERSIST_FAILED", { message: errText(e) }));
    navigator.storage.estimate().then(
      est => {
        cap.storageSt = storageState(est, cap.test.key);
        const el = document.getElementById("storageNote");
        if (el) {
          const mb = x => Math.round((x || 0) / 1048576);
          el.style.color = cap.storageSt.state === "full" ? "var(--red)" : "var(--amber)";
          el.textContent =
            cap.storageSt.state === "full"
              ? `⛔ ${t(`Not enough storage: ${mb(cap.storageSt.freeBytes)} MB free, a recording can need ${mb(cap.storageSt.needBytes)} MB. Free some space first.`, `पर्याप्त स्टोरेज नहीं: ${mb(cap.storageSt.freeBytes)} MB खाली, एक रिकॉर्डिंग को ${mb(cap.storageSt.needBytes)} MB चाहिए। पहले जगह खाली करें।`)}`
              : cap.storageSt.state === "low"
                ? `⚠ ${t(`Storage is getting low: ${mb(cap.storageSt.freeBytes)} MB free.`, `स्टोरेज कम हो रहा है: ${mb(cap.storageSt.freeBytes)} MB खाली।`)}`
                : "";
        }
        if (cap.storageSt.state !== "ok")
          logEvent(cap.storageSt.state === "full" ? "error" : "info", "STORAGE_ROOM", {
            state: cap.storageSt.state,
            freeMB: Math.round((cap.storageSt.freeBytes || 0) / 1048576),
          });
        syncDecl(cap);
      },
      e => logOnce("warn", "STORAGE_ESTIMATE_FAILED", { message: errText(e) }),
    );
  })();
  cap.declAth.onchange = () => {
    cap.dst.ath = cap.declAth.checked;
    syncDecl(cap);
  };
  cap.declCoach.onchange = () => {
    cap.dst.coach = cap.declCoach.checked;
    syncDecl(cap);
  };
  const declName = document.getElementById("declName");
  if (declName)
    declName.addEventListener("input", () => {
      state.assessor = declName.value;
      persist();
      syncDecl(cap);
    });
  syncDecl(cap);
  cap.curDecl = null;
}

export function declOk(cap) {
  return cap.dst.ath && cap.dst.coach && !!state.assessor.trim();
}

export function linesOk(cap) {
  const L = trackL(cap);
  if (cap.isEndurance) return !!L && L.lineX != null;
  return !!L && L.startX != null && L.finishX != null && Math.abs(L.finishX - L.startX) >= 0.2;
}

export function readyOk(cap) {
  return (
    declOk(cap) && (!cap.isSprint || linesOk(cap)) && videoAction(cap.vq) !== "block" && cap.storageSt.state !== "full"
  );
}

export function syncDecl(cap) {
  if (cap.isRecording) return;
  cap.btnRec.disabled = !readyOk(cap);
  const h = document.getElementById("declHint");
  if (h)
    h.textContent = readyOk(cap)
      ? ""
      : cap.storageSt.state === "full"
        ? t(
            "There is not enough storage on this phone to record. Free some space first.",
            "इस फ़ोन में रिकॉर्ड करने के लिए पर्याप्त स्टोरेज नहीं है। पहले जगह खाली करें।",
          )
        : videoAction(cap.vq) === "block"
          ? ""
          : cap.isSprint && !linesOk(cap)
            ? cap.isEndurance
              ? t("Set the start and finish line first.", "पहले शुरुआती और फ़िनिश रेखा तय करें।")
              : cap.isShuttle
                ? t(
                    "Set the start line and the far line first, 10 m apart.",
                    "पहले शुरुआती रेखा और दूर की रेखा तय करें, 10 मीटर दूर।",
                  )
                : t(
                    "Set the start and finish lines first, about 30 m apart.",
                    "पहले शुरुआती और फ़िनिश रेखा तय करें, लगभग 30 मीटर दूर।",
                  )
            : t(
                "Both confirmations and the coach name are needed to record.",
                "रिकॉर्ड करने के लिए दोनों पुष्टि और कोच का नाम ज़रूरी है।",
              );
}

// What the set-up screens share: the camera's and the storage's own message, and the declaration's controls, which
// move into the sheet.
export function camNote(cap) {
  return [
    videoAction(cap.vq) !== "allow" ? document.getElementById("vidQuality") : null,
    document.getElementById("storageNote"),
  ]
    .map(el =>
      String((el && el.textContent) || "")
        .replace(/^[^A-Za-z0-9\u0900-\u097F]+/, "")
        .trim(),
    )
    .filter(Boolean)
    .join(" ");
}

export function declNodes(cap) {
  return [
    cap.declAth.closest("label"),
    cap.declCoach.closest("label"),
    document.getElementById("declName")?.closest(".field") || null,
  ].filter(Boolean);
}
