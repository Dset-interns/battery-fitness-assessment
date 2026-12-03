// Registering an athlete and signing a consent while the phone's storage refuses the state (job consent-save, CTO re-gate R1 / T13), in the real UI.
// What the assessor sees and what is stored:
//   - the athlete is not registered: the form stays, the message says so, the stored state has no such athlete; with the storage working again the same form saves;
//   - the consent is not recorded: no "Consent recorded", the pad is empty again, the athlete in the stored state has no consent, the stored signature image is removed,
//     and with the storage working again signing again records it.
// The storage failure is made by the test: an init script makes Storage.prototype.setItem throw QuotaExceededError for the state key while window.__failSave is true.
// Synthetic names only; no camera, no video. Nothing in ios/ is changed.
import { test, expect } from "../helpers/fixtures.mjs";
import { openApp, loginAssessor, readState, STATE_KEY } from "../helpers/app.mjs";

test.setTimeout(90_000);

/** @param {import("@playwright/test").Page} page */
async function failableStorage(page) {
  await page.addInitScript(() => {
    const real = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (/** @type {any} */ (window).__failSave && String(k).startsWith("sai_ios_state_v5")) throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
      return real.call(this, k, v);
    };
  });
}
/** @param {import("@playwright/test").Page} page @param {boolean} on */
const failSave = (page, on) => page.evaluate(v => { /** @type {any} */ (window).__failSave = v; }, on);

/** Every key of the app's media store. @param {import("@playwright/test").Page} page */
const mediaKeys = page => page.evaluate(() => new Promise(resolve => {
  const r = indexedDB.open("bfa_media", 1);
  r.onsuccess = () => { const ks = r.result.transaction("media", "readonly").objectStore("media").getAllKeys(); ks.onsuccess = () => resolve(/** @type {IDBValidKey[]} */ (ks.result).map(String)); };
  r.onerror = () => resolve([]);
}));

/** @param {import("@playwright/test").Page} page */
async function fillRegistration(page) {
  await page.locator('[data-act="go"][data-s="register"]').click();
  await expect(page.locator("#f-name")).toBeVisible();
  await page.locator("#f-name").fill("Test Adult");
  await page.locator("#f-age").fill("20");
  await page.locator('[data-act="reg"][data-k="g"][data-v="Female"]').click();
  await page.locator("#f-sch").fill("Synthetic School");
  await expect(page.locator("#btnSaveAth")).toBeEnabled();
}
/** Ticks the three statements and draws a signature; does not press the save button. @param {import("@playwright/test").Page} page */
async function fillConsent(page) {
  for (const k of ["assess", "video", "data"]) await page.locator(`[data-ck="${k}"]`).check();
  const pad = page.locator("#sigpad");
  await pad.scrollIntoViewIfNeeded();
  const box = await pad.boundingBox();
  if (!box) throw new Error("signature pad has no box");
  const { x, y, width: w, height: h } = box;
  await page.mouse.move(x + w * 0.15, y + h * 0.6);
  await page.mouse.down();
  await page.mouse.move(x + w * 0.35, y + h * 0.25, { steps: 6 });
  await page.mouse.move(x + w * 0.55, y + h * 0.7, { steps: 6 });
  await page.mouse.move(x + w * 0.85, y + h * 0.35, { steps: 6 });
  await page.mouse.up();
  await expect(page.locator("#btnConsent")).toBeEnabled();
}

test("an athlete that cannot be saved is not registered: the form stays, the message says so, nothing is stored; with the storage working again it saves", async ({ page, watch }) => {
  await failableStorage(page);
  await openApp(page);
  await loginAssessor(page, "Test Assessor");
  await fillRegistration(page);
  const before = ((await readState(page))?.athletes ?? []).map((/** @type {{name: string}} */ a) => a.name);
  await failSave(page, true);
  await page.locator("#btnSaveAth").click();
  await expect(page.locator(".toast")).toContainText(/athlete could not be saved on this phone/);
  await expect(page.locator("#sigpad"), "no consent screen: nobody was registered").toHaveCount(0);
  await expect(page.locator("#f-name"), "the form is still there with what was typed").toHaveValue("Test Adult");
  expect(((await readState(page))?.athletes ?? []).map((/** @type {{name: string}} */ a) => a.name), "nothing new stored").toEqual(before);
  expect(before).not.toContain("Test Adult");

  await failSave(page, false);
  await page.locator("#btnSaveAth").click();
  await expect(page.locator("#sigpad")).toBeAttached();
  await expect.poll(async () => ((await readState(page))?.athletes ?? []).map((/** @type {{name: string}} */ a) => a.name)).toEqual([...before, "Test Adult"]);
  expect(watch.errors).toEqual([]);
});

test("a consent that cannot be saved is not recorded: no 'Consent recorded', no consent stored, the signature image removed; signing again with the storage working records it", async ({ page, watch }) => {
  await failableStorage(page);
  await openApp(page);
  await loginAssessor(page, "Test Assessor");
  await fillRegistration(page);
  await page.locator("#btnSaveAth").click();
  await expect(page.locator("#sigpad")).toBeAttached();
  await expect.poll(async () => ((await readState(page))?.athletes ?? []).some((/** @type {{name: string}} */ a) => a.name === "Test Adult")).toBe(true);

  await fillConsent(page);
  await failSave(page, true);
  await page.locator("#btnConsent").click();
  await expect(page.locator(".toast")).toContainText(/consent could not be saved on this phone/);
  await expect(page.locator("body")).not.toContainText(/Consent recorded/);
  await expect(page.locator("#sigpad"), "still on the consent screen").toBeAttached();
  await expect(page.locator("#btnConsent"), "the pad is empty again, so the assessor signs again").toBeDisabled();
  const stored = await page.evaluate(k => JSON.parse(localStorage.getItem(k) || "null"), STATE_KEY);
  expect(stored.athletes.find((/** @type {{name: string}} */ a) => a.name === "Test Adult").consent, "no consent stored").toBeUndefined();
  await expect.poll(async () => (/** @type {string[]} */ (await mediaKeys(page))).filter(k => k.startsWith("s:")), { message: "the stored signature image is removed" }).toEqual([]);

  await failSave(page, false);
  await fillConsent(page);
  await page.locator("#btnConsent").click();
  await expect(page.locator("#sigpad")).toHaveCount(0);
  await expect.poll(async () => (await readState(page))?.athletes.find((/** @type {{name: string}} */ a) => a.name === "Test Adult")?.consent?.signer).toBe("Test Adult");
  expect(watch.errors).toEqual([]);
});
