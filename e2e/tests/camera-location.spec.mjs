// The location sidecar through a real recording: only with the person's consent, bound to the video by its hash inside the signed declaration; refused
// permission gives "no fix" with the reason; no consent means the phone is never asked and no coordinates are kept anywhere.
import { test, expect } from "../helpers/fixtures.mjs";
import { ensureFakeCameras, SPRINT } from "../../tools/fixtures/fake_camera.mjs";
import { STATE_KEY } from "../helpers/app.mjs";
import { installTestKeystore } from "../helpers/keystore.mjs";
import { createHash } from "node:crypto";

const { sprint } = ensureFakeCameras();
test.setTimeout(120_000);
test.use({ launchOptions: { args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${sprint}`, "--autoplay-policy=no-user-gesture-required"] } });

/** @param {boolean} location */
const seed = location => ({
  lang: "en", route: "cell", sequencing: "ATHLETE_WISE", cameraDistanceM: 2.5, calib: {}, assessor: "Test Assessor", trackLines: { sprint_30m: { startX: SPRINT.startX, finishX: SPRINT.finishX } },
  athletes: [{ id: 1, name: "Sample Athlete", age: 16, gender: "M", consent: { v: 2, at: Date.now(), signer: "Sample Athlete", rel: "self", minor: false, items: { assess: true, video: true, data: true, parent_height: false, location } } }],
  selectedAthleteId: 1, selectedTestKey: "sprint_30m", results: {}, session: { mode: "COACH", athleteIds: [1], startedAt: Date.now(), date: new Date().toISOString().slice(0, 10) },
});

/** Runs one recording of the synthetic 30 m clip and returns the stored attempt and the stored location record (if any). @param {import("@playwright/test").Page} page @param {boolean} location */
async function record(page, location) {
  await installTestKeystore(page);
  await page.goto("/index.html");
  await page.evaluate(([k, s]) => localStorage.setItem(k, JSON.stringify(s)), /** @type {const} */ ([STATE_KEY, seed(location)]));
  await page.reload();
  await page.getByRole("button", { name: /start capture|कैप्चर/i }).first().click();
  await expect(page.locator("#vidQuality")).toContainText(/1280×720/, { timeout: 15_000 });
  await page.evaluate(() => { for (const id of ["declAth", "declCoach"]) { const c = /** @type {HTMLInputElement} */ (document.getElementById(id)); c.checked = true; c.dispatchEvent(new Event("change")); } });
  await expect(page.locator("#btnRecToggle")).toBeEnabled();
  await page.waitForFunction(() => {
    const v = /** @type {HTMLVideoElement} */ (document.getElementById("camVideo")); if (!v || !v.videoWidth) return false;
    const c = document.createElement("canvas"); c.width = 16; c.height = 9; const g = c.getContext("2d"); if (!g) return false; g.drawImage(v, 0, 0, 16, 9);
    const d = g.getImageData(15, 8, 1, 1).data; return d[0] > 235 && d[1] > 235 && d[2] > 235;
  }, null, { timeout: 30_000, polling: 50 });
  await page.locator("#btnRecToggle").click();
  await expect(page.locator("#btnRecToggle")).toHaveCount(0, { timeout: 60_000 });
  const state = await page.evaluate(k => JSON.parse(localStorage.getItem(k) || "null"), STATE_KEY);
  const r = state.results["1:sprint_30m"];
  const gps = await page.evaluate(k => new Promise(resolve => {
    const q = indexedDB.open("bfa_media", 1);
    q.onsuccess = () => { const g = q.result.transaction("media", "readonly").objectStore("media").get(k + ":gps"); g.onsuccess = () => resolve(g.result || null); };
  }), r.video.key);
  return { r, gps: /** @type {{text: string, sha256: string, athleteId: number}|null} */ (gps), state };
}

test.describe("with the person's consent to location and the phone's permission", () => {
  test.use({ permissions: ["camera", "geolocation"], geolocation: { latitude: 12.971599, longitude: 77.594566, accuracy: 12 } });
  test("the sidecar is kept with the video and its hash is inside the signed declaration", async ({ page }) => {
    const { r, gps } = await record(page, true);
    expect(r.declaration.signed).toBe(true);
    const doc = JSON.parse(r.declaration.canonical);
    expect(gps, "the sidecar record is stored next to the video").not.toBeNull();
    expect(doc.gps).toEqual({ sha256: gps?.sha256 });
    expect(createHash("sha256").update(gps?.text ?? "").digest("hex"), "the stored text is exactly what was hashed").toBe(gps?.sha256);
    const side = JSON.parse(gps?.text ?? "{}");
    expect(side).toMatchObject({ v: 1, lat: 12.971599, lon: 77.594566, accuracy_m: 12 });
    expect(gps?.athleteId, "the record belongs to the athlete, so a withdrawal removes it").toBe(1);
    expect(JSON.stringify(r), "the coordinates are not in the result or the state").not.toMatch(/12\.97/);
  });
});

test.describe("with consent but the phone's permission refused", () => {
  test.use({ permissions: ["camera"] });
  test("no fix, with the reason, and the declaration is still signed", async ({ page }) => {
    const { r, gps } = await record(page, true);
    expect(gps).toBeNull();
    expect(r.declaration.signed).toBe(true);
    expect(JSON.parse(r.declaration.canonical).gps).toEqual({ no_fix: "permission_denied" });
  });
});

test.describe("without consent to location", () => {
  test.use({ permissions: ["camera", "geolocation"], geolocation: { latitude: 12.971599, longitude: 77.594566, accuracy: 12 } });
  test("the phone is never asked for its position and no coordinates are kept, even though the permission is available", async ({ page }) => {
    await page.addInitScript(() => { /** @type {any} */ (window).__geoCalls = 0; const orig = navigator.geolocation.getCurrentPosition.bind(navigator.geolocation); navigator.geolocation.getCurrentPosition = (...a) => { /** @type {any} */ (window).__geoCalls++; return orig(...a); }; });
    const { r, gps, state } = await record(page, false);
    expect(await page.evaluate(() => /** @type {any} */ (window).__geoCalls)).toBe(0);
    expect(gps).toBeNull();
    expect(JSON.parse(r.declaration.canonical).gps).toEqual({ no_fix: "consent_not_given" });
    expect(JSON.stringify(state)).not.toMatch(/12\.97|77\.59/);
  });
});
