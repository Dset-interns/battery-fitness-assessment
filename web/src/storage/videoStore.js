// @ts-nocheck
// The videos and pictures on the phone (IndexedDB).
import { toast } from "../app/render.js";
import { NB } from "../app/view.js";
import { encodePhotoWithinLimit } from "../protocol/limits.js";
import { t } from "../shared/i18n.js";
import { errText, logEvent } from "../shared/log.js";

// ---- On-device media store ------------------------------------------------------------
// One video per attempt and one photo (the scale display) per athlete, kept as Blobs in IndexedDB so they never leave
// the phone (rulings C23, C36, C42). Metadata that the screens need synchronously lives on the attempt itself.
export const VDB = (() => {
  let dbp = null;
  const open = () =>
    dbp ||
    (dbp = new Promise((res, rej) => {
      const r = indexedDB.open("bfa_media", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("media");
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    }));
  const tx = (mode, fn) =>
    open().then(
      db =>
        new Promise((res, rej) => {
          const t = db.transaction("media", mode);
          const rq = fn(t.objectStore("media"));
          t.oncomplete = () => res(rq && rq.result);
          t.onerror = () => rej(t.error);
          t.onabort = () => rej(t.error);
        }),
    );
  return {
    put: (k, v) => tx("readwrite", st => st.put(v, k)),
    get: k => tx("readonly", st => st.get(k)),
    del: k => tx("readwrite", st => st.delete(k)),
    keys: prefix => tx("readonly", st => st.getAllKeys(IDBKeyRange.bound(prefix, prefix + "\uffff"))),
    removeFor: athleteId =>
      open().then(
        db =>
          new Promise((res, rej) => {
            const trx = db.transaction("media", "readwrite");
            const cur = trx.objectStore("media").openCursor();
            cur.onsuccess = () => {
              const c = cur.result;
              if (!c) return;
              if (c.value && c.value.athleteId === athleteId) c.delete();
              c.continue();
            };
            trx.oncomplete = () => res();
            trx.onerror = trx.onabort = () => rej(trx.error);
          }),
      ),
  };
})();

// ---- 30 m run: timing from video motion ------------------------------------------------------------------
// Handbook Test 7 and ruling C48: timing starts at the athlete's first movement and ends when the torso reaches the
// vertical line of the finish line. A fixed phone sees both lines. Per frame we measure how many pixels changed
// against the previous frame and where they are, so no pose model is needed at 20 m range, and the result does not
// depend on a scale: the two lines the coach taps define the course.
// The reference frame saved with a test's lines: a gray picture, stored once when the lines are tapped.
export function trackRefSave(key, f) {
  try {
    let s = "";
    for (let i = 0; i < f.g.length; i += 8192) s += String.fromCharCode.apply(null, f.g.subarray(i, i + 8192));
    localStorage.setItem("sai_trackref_" + key, JSON.stringify({ w: f.w, h: f.h, d: btoa(s) }));
  } catch (e) {
    logEvent("warn", "TRACKREF_SAVE_FAILED", { key, message: errText(e) });
  }
}

export function trackRefLoad(key, w, h) {
  try {
    const o = JSON.parse(localStorage.getItem("sai_trackref_" + key) || "null");
    if (!o || o.w !== w || o.h !== h) return null;
    const bin = atob(o.d);
    const g = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) g[i] = bin.charCodeAt(i);
    return { g, w, h };
  } catch {
    return null;
  }
}

export function trackRefDrop(key) {
  try {
    localStorage.removeItem("sai_trackref_" + key);
  } catch (e) {
    logEvent("warn", "TRACKREF_DROP_FAILED", { key, message: errText(e) });
  }
}

export const fmtMB = b => (b / 1048576).toFixed(b < 10485760 ? 1 : 0) + " MB";

export async function downloadMedia(key, fname) {
  try {
    const rec = await VDB.get(key);
    if (!rec || !rec.blob) return toast(t("This file is not stored on this phone", "यह फ़ाइल इस फ़ोन पर सहेजी नहीं है"));
    if (NB && NB.saveFile) {
      if (rec.blob.size > 60 * 1048576)
        return toast(
          t(
            "This file is too large to save from the app. Use Sync to send it.",
            "यह फ़ाइल ऐप से सहेजने के लिए बहुत बड़ी है। भेजने के लिए सिंक करें।",
          ),
        );
      const ext =
        rec.mime && rec.mime.includes("mp4")
          ? ".mp4"
          : rec.mime && rec.mime.includes("webm")
            ? ".webm"
            : rec.mime && rec.mime.includes("jpeg")
              ? ".jpg"
              : rec.mime && rec.mime.includes("png")
                ? ".png"
                : "";
      const b64 = await new Promise(r => {
        const fr = new FileReader();
        fr.onload = () => r(String(fr.result).split(",")[1]);
        fr.readAsDataURL(rec.blob);
      });
      if (!NB.saveFile(fname + ext, rec.mime || "", b64)) toast(t("Could not save the file", "फ़ाइल सहेजी नहीं जा सकी"));
      return;
    }
    const url = URL.createObjectURL(rec.blob);
    const a = document.createElement("a");
    a.href = url;
    a.download =
      fname +
      (rec.mime && rec.mime.includes("mp4")
        ? ".mp4"
        : rec.mime && rec.mime.includes("webm")
          ? ".webm"
          : rec.mime && rec.mime.includes("jpeg")
            ? ".jpg"
            : "");
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch {
    toast(t("Could not read the stored file", "सहेजी फ़ाइल पढ़ी नहीं जा सकी"));
  }
}

// Downscale a photo so the stored evidence stays inside the size range of the Concept Note (100 KB to 1 MB;
// src/protocol/limits.js). The best encoding that is not over the limit is kept; a photo that comes out under the
// minimum is kept too and the assessor is told.
export async function shrinkPhoto(file) {
  const bmp = await createImageBitmap(file);
  return encodePhotoWithinLimit(({ maxEdge, quality }) => {
    const k = Math.min(1, maxEdge / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k);
    c.height = Math.round(bmp.height * k);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    return new Promise(r => c.toBlob(r, "image/jpeg", quality));
  });
}
