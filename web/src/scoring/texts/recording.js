// Texts: what broke a recording.

/** @satisfies {Record<string, import("../reasons.js").Entry>} */
export const RECORDING = {
  // ---- What broke a recording (src/integrity/continuity.js). The five breaks the phone itself reported cap a green
  // result at amber (reasons); the two that rest on an own-design limit are phrases only and never change a result
  // ----
  TAKE_APP_IN_BACKGROUND: {
    kind: "reason",
    en: "Recording interrupted: the app was in the background at {atSec:1} s for {forSec:1} s, so the result is capped at amber. Check it, or record again",
    hi: "रिकॉर्डिंग बीच में रुकी: {atSec:1} सेकंड पर ऐप {forSec:1} सेकंड के लिए पीछे चला गया, इसलिए नतीजा एम्बर है। इसे जाँचें या फिर रिकॉर्ड करें",
  }, // NEW-HI

  TAKE_CAMERA_INTERRUPTED: {
    kind: "reason",
    en: "Recording interrupted: the camera was interrupted at {atSec:1} s for {forSec:1} s, so the result is capped at amber. Check it, or record again",
    hi: "रिकॉर्डिंग बीच में रुकी: {atSec:1} सेकंड पर कैमरा {forSec:1} सेकंड के लिए रुका, इसलिए नतीजा एम्बर है। इसे जाँचें या फिर रिकॉर्ड करें",
  }, // NEW-HI

  TAKE_RECORDER_PAUSED: {
    kind: "reason",
    en: "Recording interrupted: the recorder paused at {atSec:1} s for {forSec:1} s, so the result is capped at amber. Check it, or record again",
    hi: "रिकॉर्डिंग बीच में रुकी: {atSec:1} सेकंड पर रिकॉर्डर {forSec:1} सेकंड के लिए रुका, इसलिए नतीजा एम्बर है। इसे जाँचें या फिर रिकॉर्ड करें",
  }, // NEW-HI

  TAKE_CAMERA_LOST: {
    kind: "reason",
    en: "Recording interrupted: the camera stopped at {atSec:1} s, so the result is capped at amber. Check it, or record again",
    hi: "रिकॉर्डिंग बीच में रुकी: {atSec:1} सेकंड पर कैमरा बंद हो गया, इसलिए नतीजा एम्बर है। इसे जाँचें या फिर रिकॉर्ड करें",
  }, // NEW-HI

  TAKE_RECORDER_FAILED: {
    kind: "reason",
    en: "Recording interrupted: the recorder failed at {atSec:1} s, so the result is capped at amber. Check it, or record again",
    hi: "रिकॉर्डिंग बीच में रुकी: {atSec:1} सेकंड पर रिकॉर्डर विफल हो गया, इसलिए नतीजा एम्बर है। इसे जाँचें या फिर रिकॉर्ड करें",
  }, // NEW-HI

  TAKE_FRAMES_STOPPED: {
    kind: "part",
    en: "no frame was analysed for {forSec:1} s from {atSec:1} s",
    hi: "{atSec:1} सेकंड से {forSec:1} सेकंड तक कोई फ़्रेम नहीं जाँचा गया",
  }, // NEW-HI

  TAKE_FILE_SHORTER: {
    kind: "part",
    en: "the saved video is {missingSec:1} s shorter than the {recordedSec:1} s recorded",
    hi: "सहेजा गया वीडियो रिकॉर्ड किए गए {recordedSec:1} सेकंड से {missingSec:1} सेकंड छोटा है",
  }, // NEW-HI

  CAMERA_SOURCE_SUSPECT: {
    kind: "reason",
    en: "The camera looks like a virtual or fake camera ({label}), so the result is capped at amber: record with the phone's own camera",
    hi: "कैमरा वर्चुअल या नकली कैमरा लगता है ({label}), इसलिए नतीजा एम्बर है: फ़ोन के अपने कैमरे से रिकॉर्ड करें",
  }, // NEW-HI
};
