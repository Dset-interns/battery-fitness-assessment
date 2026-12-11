// The 30 m run end to end through Chrome's fake camera: capture -> analysis -> result -> report card.
// The camera plays a synthetic clip (tools/fixtures/fake_camera.mjs): a bright block runs between the two lines in a known time. Nothing here
// is a person, so the pose model finds nobody near the finish and the finish is read from the motion centre: the result is valid, capped at amber,
// and says so. The same clip is the fixture for the pose-injection tests of the next step.
import { test, expect } from "../helpers/fixtures.mjs";
import { ensureFakeCameras, SPRINT, SPRINT_TRUE_TIME_S } from "../../tools/fixtures/fake_camera.mjs";
import { STATE_KEY } from "../helpers/app.mjs";
import { installTestKeystore } from "../helpers/keystore.mjs";
import { verifySignature, DECLARATION_VERSION } from "../../ios/iphone-pwa/src/integrity/declaration.js";
import { createHash, webcrypto } from "node:crypto";

const { sprint } = ensureFakeCameras();
test.use({
  permissions: ["camera"],
  launchOptions: { args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${sprint}`, "--autoplay-policy=no-user-gesture-required"] },
});
test.setTimeout(120_000);

/** @param {"en"|"hi"} lang */
const seed = lang => ({
  lang, route: "cell", sequencing: "ATHLETE_WISE", cameraDistanceM: 2.5, lastRefCm: 29.7, boxZeroCm: 23, calib: {}, assessor: "Test Assessor",
  trackLines: { sprint_30m: { startX: SPRINT.startX, finishX: SPRINT.finishX } },
  athletes: [{ id: 1, name: "Sample Athlete", age: 16, gender: "M", consent: { v: 2, at: Date.now(), signer: "Sample Athlete", rel: "self", minor: false, items: { assess: true, video: true, data: true, parent_height: false, location: false } } }],
  selectedAthleteId: 1, selectedTestKey: "sprint_30m", results: {}, session: { mode: "COACH", athleteIds: [1], startedAt: Date.now(), date: new Date().toISOString().slice(0, 10) },
});

for (const lang of /** @type {const} */ (["en", "hi"])) {
  test(`30 m run through the fake camera: capture, analysis, result and report card (${lang})`, async ({ page, watch }) => {
    await installTestKeystore(page);
    await page.goto("/index.html");
    await page.evaluate(([k, s]) => localStorage.setItem(k, JSON.stringify(s)), /** @type {const} */ ([STATE_KEY, seed(lang)]));
    await page.reload();
    await page.getByRole("button", { name: /start capture|कैप्चर/i }).first().click();
    await expect(page.locator("#btnRecToggle")).toBeVisible();
    // The camera must deliver 1280x720 at 30 fps for the recording to be allowed (the video-quality rule): wait for the line to say so.
    await expect(page.locator("#vidQuality")).toContainText(/1280×720/, { timeout: 15_000 });
    await expect(page.locator("#vidQuality")).not.toContainText(/cannot record|रिकॉर्ड नहीं कर सकता/);
    await page.evaluate(() => { for (const id of ["declAth", "declCoach"]) { const c = /** @type {HTMLInputElement} */ (document.getElementById(id)); c.checked = true; c.dispatchEvent(new Event("change")); } });
    await expect(page.locator("#btnRecToggle")).toBeEnabled();
    // The clip loops every 20 s and starts with a white marker square in the bottom-right corner: start recording right after it, so the run falls inside the recording.
    await page.waitForFunction(() => {
      const v = /** @type {HTMLVideoElement} */ (document.getElementById("camVideo")); if (!v || !v.videoWidth) return false;
      const c = document.createElement("canvas"); c.width = 16; c.height = 9; const g = c.getContext("2d"); if (!g) return false; g.drawImage(v, 0, 0, 16, 9);
      const d = g.getImageData(15, 8, 1, 1).data; return d[0] > 235 && d[1] > 235 && d[2] > 235;      // the corner cell is white only while the marker shows
    }, null, { timeout: 30_000, polling: 50 });
    await page.locator("#btnRecToggle").click();
    // The recording ends by itself shortly after the finish line is crossed (and not before the 10 s minimum).
    await expect(page.locator("#btnRecToggle")).toHaveCount(0, { timeout: 60_000 });
    const text = await page.evaluate(() => document.body.innerText);
    expect(text, "the attempt must be accepted, not rejected").not.toMatch(/ATTEMPT REJECTED|अस्वीकृत/i);
    const m = text.match(/(\d+\.\d\d)\s*s\b/);
    expect(m, "the result screen shows the time in seconds").not.toBeNull();
    const time = Number(m?.[1]);
    expect(Math.abs(time - SPRINT_TRUE_TIME_S), `time ${time} s against the clip's true ${SPRINT_TRUE_TIME_S.toFixed(2)} s`).toBeLessThan(0.35);
    // stored: valid, amber (no person for the pose model: the motion centre stood in), with the reason
    const state = await page.evaluate(k => JSON.parse(localStorage.getItem(k) || "null"), STATE_KEY);
    const r = state.results["1:sprint_30m"];
    expect(r.valid).toBe(true); expect(r.confidence).toBe("AMBER"); expect(r.unit).toBe("s");
    // stored as codes and numbers, never as words (KI-007): the reason, the method and the audit line are codes
    expect(r.reasons.map((/** @type {{code: string}} */ x) => x.code)).toEqual(["FINISH_FROM_MOTION_CENTRE"]);
    expect(r.method.code).toBe("METHOD_SPRINT_MOTION");
    expect(r.audit.map((/** @type {{code: string}} */ a) => a.code)).toContain("FINISH_FROM_MOTION_CENTRE");
    expect(typeof r.method, "no display text is stored").toBe("object");
    // no "label" or "detail" sentence anywhere, except the camera's own device name that the interruption check keeps (a "camera" object: data, not a translation)
    const storedJson = JSON.stringify(r);
    expect(storedJson).toMatch(/"camera":\{[^}]*"label":"/);
    expect(storedJson.replace(/"camera":\{[^}]*\}/g, "")).not.toMatch(/"(label|detail)"/);
    expect(state.resultSchema).toBe(2);
    expect(r.meta.camW).toBeGreaterThanOrEqual(1280); expect(r.meta.camFps).toBeGreaterThanOrEqual(27);
    // the video was stored BEFORE the result was counted, and nothing is left half-written
    const media = await page.evaluate(() => new Promise(resolve => {
      const r = indexedDB.open("bfa_media", 1);
      r.onsuccess = () => { const st = r.result.transaction("media", "readonly").objectStore("media"), ks = st.getAllKeys(), vs = st.getAll(); vs.onsuccess = () => resolve(/** @type {IDBValidKey[]} */ (ks.result).map((k, i) => ({ key: String(k), size: vs.result[i] && vs.result[i].blob ? vs.result[i].blob.size : null }))); };
    }));
    const stored = /** @type {Array<{key: string, size: number|null}>} */ (media).find(m => m.key === r.video.key);
    expect(stored?.size, "the attempt's video is in the store with its size").toBe(r.video.sizeBytes);
    expect(r.video.sizeBytes).toBeGreaterThan(10_000);
    expect(/** @type {Array<{key: string}>} */ (media).filter(m => /^[jc]:/.test(m.key)), "no journal and no pieces are left").toEqual([]);
    // the declaration is signed by the (test) Keystore, binds the stored video by its SHA-256, and any change to it breaks the signature
    expect(r.declaration.signed, JSON.stringify(r.declaration)).toBe(true);
    const bytes = /** @type {number[]} */ (await page.evaluate(k => new Promise(resolve => {
      const q = indexedDB.open("bfa_media", 1);
      q.onsuccess = () => { const g = q.result.transaction("media", "readonly").objectStore("media").get(k); g.onsuccess = () => g.result.blob.arrayBuffer().then(/** @param {ArrayBuffer} b */ b => resolve(Array.from(new Uint8Array(b)))); };
    }), r.video.key));
    const sha = createHash("sha256").update(Buffer.from(bytes)).digest("hex");
    expect(r.declaration.videoSha256, "the declaration carries the SHA-256 of the stored video").toBe(sha);
    const doc = JSON.parse(r.declaration.canonical);
    expect(doc).toMatchObject({ v: DECLARATION_VERSION, athlete: "1", test: "sprint_30m", attempt: 1, video: { sha256: sha, bytes: bytes.length }, gps: { no_fix: "consent_not_given" } });
    expect(doc.declared.assessor).toBe("Test Assessor");
    const subtle = /** @type {SubtleCrypto} */ (/** @type {unknown} */ (webcrypto.subtle));
    const verify = (/** @type {string} */ text) => verifySignature({ bytes: new TextEncoder().encode(text), signature: new Uint8Array(Buffer.from(r.declaration.signatureDer, "base64")), publicKeyRaw: new Uint8Array(Buffer.from(r.declaration.publicKeyRaw, "base64")), subtle });
    expect((await verify(r.declaration.canonical)).ok, "the signature verifies").toBe(true);
    expect((await verify(r.declaration.canonical.replace(`"attempt":1`, `"attempt":2`))).ok, "an altered declaration does not verify").toBe(false);
    expect((await verify(r.declaration.canonical.replace(sha.slice(0, 8), "00000000"))).ok, "a different video hash does not verify").toBe(false);
    // the report card shows the same time
    await page.evaluate(k => { const s = JSON.parse(localStorage.getItem(k) || "{}"); s.route = "report"; localStorage.setItem(k, JSON.stringify(s)); }, STATE_KEY);
    await page.reload();
    await expect(page.locator("body")).toContainText(String(r.value.toFixed(2)));
    expect(watch.errors).toEqual([]);
  });
}
