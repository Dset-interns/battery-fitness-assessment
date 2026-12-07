// The permitted attempts and the assessor's retake, in the real page (KHOJ: best of the permitted attempts; ruling C23).
// Everything here is on the test prep (cell) screen from a saved state: no camera is needed, and the data is synthetic.
import { test, expect } from "../helpers/fixtures.mjs";
import { readState } from "../helpers/app.mjs";
import { seedState, loadState } from "../helpers/seed.mjs";

/** @param {number|null} v @param {Record<string, unknown>} [x] */
const att = (v, x = {}) => (v === null
  ? { valid: false, value: null, unit: "s", confidence: "RED", rejectKind: "nothing", reasons: [{ code: "NO_START" }], method: null, audit: [{ code: "NO_START", valid: false }], ...x }
  : { valid: true, value: v, unit: "s", confidence: "GREEN", reasons: [], method: { code: "METHOD_MANUAL_ENTRY" }, audit: [], ...x });
/** @param {Array<Record<string, unknown>>} hist */
const cell = hist => ({ ...hist[hist.length - 1], attemptsHistory: hist });

test('KHOJ Test 8 and ruling C22: "One attempt will be given": a used attempt turns Start capture off and says why', async ({ page }) => {
  await loadState(page, seedState({ lang: "en", testKey: "shuttle_run", results: { "1:shuttle_run": cell([att(null)]) } }));
  await expect(page.locator("#btnOpenCamera")).toBeDisabled();
  await expect(page.locator("#attemptsFull")).toContainText(/1 permitted attempt/);
  await expect(page.locator(".eyebrow", { hasText: /Attempts so far/ })).toContainText("1/1");
});

test('ruling C23: the assessor sets a fouled/failed attempt aside with a reason, and the slot is free again; the audit names the attempt', async ({ page }) => {
  await loadState(page, seedState({ lang: "en", testKey: "shuttle_run", results: { "1:shuttle_run": cell([att(null)]) } }));
  await page.locator('[data-act="retake"][data-n="1"]').click();
  await expect(page.locator('[data-act="retakeConfirm"]')).toBeDisabled();                  // no reason chosen yet
  await page.locator('[data-act="retakeReason"][data-c="RETAKE_INTERRUPTED"]').click();
  await page.locator('[data-act="retakeConfirm"]').click();
  await expect(page.locator("#btnOpenCamera")).toBeEnabled();
  await expect(page.locator("#attemptsAwaiting")).toContainText("Attempt 1 was set aside");
  await expect(page.getByText(/Attempt 1 set aside by the assessor: retake, not a fair opportunity \(Interrupted/)).toBeVisible();
  const st = await readState(page), c = st.results["1:shuttle_run"];
  expect(c.attemptsHistory).toHaveLength(1);                                                 // nothing is deleted
  expect(c.attemptsHistory[0].retake).toMatchObject({ code: "RETAKE_INTERRUPTED", by: "Test Assessor" });
  expect(c.valid).toBe(false); expect(c.reasons.map((/** @type {any} */ r) => r.code)).toEqual(["RETAKE_PENDING"]);
});

test("a set-aside attempt never counts: the score stays the best of the attempts that do", async ({ page }) => {
  const hist = [att(5.9), att(4.1)];                                                          // 30 m: two attempts allowed, the faster one is the score
  await loadState(page, seedState({ lang: "en", testKey: "sprint_30m", results: { "1:sprint_30m": cell(hist) } }));
  await expect(page.locator("#btnOpenCamera")).toBeDisabled();
  await page.locator('[data-act="retake"][data-n="2"]').click();
  await page.locator('[data-act="retakeReason"][data-c="RETAKE_EQUIPMENT"]').click();
  await page.locator('[data-act="retakeConfirm"]').click();
  const c = (await readState(page)).results["1:sprint_30m"];
  expect(c.value).toBe(5.9);                                                                  // the 4.1 s attempt was set aside
  await expect(page.locator("#btnOpenCamera")).toBeEnabled();
  await expect(page.locator(".eyebrow", { hasText: /Attempts so far/ })).toContainText("1/2");
});

test("the retake screen is in Hindi when the app is in Hindi", async ({ page }) => {
  await loadState(page, seedState({ lang: "hi", testKey: "shuttle_run", results: { "1:shuttle_run": cell([att(null)]) } }));
  await expect(page.locator("#attemptsFull")).toContainText(/[ऀ-ॿ]/);
  await page.locator('[data-act="retake"][data-n="1"]').click();
  await expect(page.locator("#retakePicker")).toContainText("निष्पक्ष अवसर");
  await page.locator('[data-act="retakeReason"][data-c="RETAKE_OTHER"]').click();
  await page.locator('[data-act="retakeConfirm"]').click();
  await expect(page.locator("#attemptsAwaiting")).toContainText(/[ऀ-ॿ]/);
});

test("results made before the limit: recounted loudly at load, with the old and the new value, and nothing deleted", async ({ page }) => {
  const hist = [att(5.9), att(5.6), att(4.2)];                                                // three 30 m attempts recorded when any number counted; two are permitted
  await loadState(page, seedState({ lang: "en", testKey: "sprint_30m", results: { "1:sprint_30m": cell(hist) } }));
  await expect(page.locator("#recountNote")).toContainText("1 result(s) were recounted");
  const c = (await readState(page)).results["1:sprint_30m"];
  expect(c.value).toBe(5.6);
  expect(c.confidence).toBe("AMBER");
  expect(c.reasons).toContainEqual({ code: "ATTEMPTS_LEGACY_RECOUNT", params: { recorded: 3, permitted: 2, was: 4.2, now: 5.6 } });
  expect(c.attemptsHistory).toHaveLength(3);
  await page.locator('[data-act="recountok"]').click();
  await expect(page.locator("#recountNote")).toHaveCount(0);
});
