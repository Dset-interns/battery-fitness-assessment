// The permitted attempts and the assessor's retake, in the real page (KHOJ: best of the permitted attempts; ruling C23).
// Everything here is on the test prep (cell) screen from a saved state: no camera is needed, and the data is synthetic.
import { test, expect } from "../helpers/fixtures.mjs";
import { readState } from "../helpers/app.mjs";
import { seedState, loadState } from "../helpers/seed.mjs";

/** An athlete foul (the sit-up rule 2c: never lay flat), which uses the trial. @param {number|null} v @param {Record<string, unknown>} [x] */
const att = (v, x = {}) => (v === null
  ? { valid: false, value: null, unit: "reps", confidence: "RED", rejectKind: "foul", reasons: [{ code: "SITUP_NEVER_FLAT", params: { minTorso: 40, maxFlat: 24 } }], method: null, audit: [{ code: "SITUP_NEVER_FLAT", valid: false }], ...x }
  : { valid: true, value: v, unit: "s", confidence: "GREEN", reasons: [], method: { code: "METHOD_MANUAL_ENTRY" }, audit: [], ...x });
/** A technical rejection (the phone moved), which uses no attempt. @param {Record<string, unknown>} [x] */
const tech = (x = {}) => att(null, { rejectKind: "nothing", reasons: [{ code: "PHONE_NOT_STEADY" }], audit: [{ code: "PHONE_NOT_STEADY", valid: false }], ...x });
/** @param {Array<Record<string, unknown>>} hist */
const cell = hist => ({ ...hist[hist.length - 1], attemptsHistory: hist });
/** The attempts are in a folded list: open it. @param {import("@playwright/test").Page} page */
const unfold = page => page.locator("#attemptsOther > summary").click();

test('KHOJ Test 9: "Only one trial shall be allowed": an athlete foul uses the trial, so Start capture is off and says why', async ({ page }) => {
  await loadState(page, seedState({ lang: "en", testKey: "sit_ups", results: { "1:sit_ups": cell([att(null)]) } }));
  await expect(page.locator("#btnOpenCamera")).toBeDisabled();
  await expect(page.locator("#attemptsFull")).toContainText("The attempt is used");
  await expect(page.locator(".hp2-tries li")).toHaveCount(1);
  await expect(page.locator(".hp2-tries li"), "the one attempt is used up").toContainText("Not saved");
});

test('ruling C23: the assessor sets a fouled/failed attempt aside with a reason, and the slot is free again; the audit names the attempt', async ({ page }) => {
  await loadState(page, seedState({ lang: "en", testKey: "sit_ups", results: { "1:sit_ups": cell([att(null)]) } }));
  await unfold(page);
  await page.locator('[data-act="retake"][data-n="1"]').click();
  await expect(page.locator('[data-act="retakeConfirm"]')).toBeDisabled();                  // no reason chosen yet
  await page.locator('[data-act="retakeReason"][data-c="RETAKE_INTERRUPTED"]').click();
  await page.locator('[data-act="retakeConfirm"]').click();
  await expect(page.locator("#btnOpenCamera")).toBeEnabled();
  await expect(page.locator("#attemptsAwaiting")).toContainText("Attempt 1 was set aside");
  await unfold(page);
  await expect(page.getByText(/Attempt 1 set aside by the assessor: retake, not a fair opportunity \(Interrupted/)).toBeVisible();
  const st = await readState(page), c = st.results["1:sit_ups"];
  expect(c.attemptsHistory).toHaveLength(1);                                                 // nothing is deleted
  expect(c.attemptsHistory[0].retake).toMatchObject({ code: "RETAKE_INTERRUPTED", by: "Test Assessor" });
  expect(c.valid).toBe(false); expect(c.reasons.map((/** @type {any} */ r) => r.code)).toEqual(["RETAKE_PENDING"]);
});

test("a set-aside attempt never counts: the score stays the best of the attempts that do", async ({ page }) => {
  const hist = [att(5.9), att(4.1)];                                                          // 30 m: two attempts allowed, the faster one is the score
  await loadState(page, seedState({ lang: "en", testKey: "sprint_30m", results: { "1:sprint_30m": cell(hist) } }));
  await expect(page.locator("#btnOpenCamera")).toBeDisabled();
  await unfold(page);
  await page.locator('[data-act="retake"][data-n="2"]').click();
  await page.locator('[data-act="retakeReason"][data-c="RETAKE_EQUIPMENT"]').click();
  await page.locator('[data-act="retakeConfirm"]').click();
  const c = (await readState(page)).results["1:sprint_30m"];
  expect(c.value).toBe(5.9);                                                                  // the 4.1 s attempt was set aside
  await expect(page.locator("#btnOpenCamera")).toBeEnabled();
  await expect(page.locator(".hp2-tries li")).toHaveText([/^5\.90? sBest$/, /^–Attempt 2$/]);                 // one of the two is used
});

test("the retake screen is in Hindi when the app is in Hindi", async ({ page }) => {
  await loadState(page, seedState({ lang: "hi", testKey: "sit_ups", results: { "1:sit_ups": cell([att(null)]) } }));
  await expect(page.locator("#attemptsFull")).toContainText(/[ऀ-ॿ]/);
  await unfold(page);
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

test('owner decision 8 Dec: a technical rejection (the phone moved) does not use the trial: Start capture stays on, and the screen says so', async ({ page }) => {
  await loadState(page, seedState({ lang: "en", testKey: "sit_ups", results: { "1:sit_ups": cell([tech()]) } }));
  await expect(page.locator("#btnOpenCamera")).toBeEnabled();
  await expect(page.locator("#attemptsFull")).toHaveCount(0);
  await expect(page.locator(".hp2-tries li")).toHaveCount(1);
  await expect(page.locator(".hp2-tries li"), "the one attempt is still free").toContainText("–");
  await unfold(page);
  await expect(page.locator(".hp2-rows li").first()).toContainText("Technical problem: not counted as an attempt");
});

test('owner decision 8 Dec: Height has no limit and the LATEST reading stands; the earlier ones stay, with their time, and there is no retake button', async ({ page }) => {
  const h = (/** @type {number} */ v, /** @type {number} */ at) => ({ valid: true, value: v, unit: "cm", confidence: "AMBER", reasons: [{ code: "MANUAL_OVERRIDE" }], method: { code: "METHOD_MANUAL_ENTRY" }, audit: [], atMs: at });
  const hist = [h(171.2, Date.UTC(2026, 11, 8, 10, 0)), h(170.4, Date.UTC(2026, 11, 8, 10, 5)), h(172.0, Date.UTC(2026, 11, 8, 10, 9))];
  await loadState(page, seedState({ lang: "en", testKey: "height", results: { "1:height": { ...hist[2], attemptsHistory: hist } } }));
  await expect(page.locator(".hp2-card summary")).toContainText("172.0 cm");
  await page.locator(".hp2-card summary").click();
  await expect(page.locator(".hp2-foot")).toContainText("The latest one counts");
  await expect(page.locator('[data-act="retake"]')).toHaveCount(0);
  await expect(page.locator("#btnOpenCamera")).toBeEnabled();
  await expect(page.locator(".hp2-earlier li").last()).toContainText(/171\.2 cm.*Attempt 1 · Replaced by a later reading.*2026/);
  expect((await readState(page)).results["1:height"].value).toBe(172.0);
});

test("owner decision 8 Dec: a retake shows on the report card with its reason and the attempt that replaced it", async ({ page }) => {
  const set = att(null, { retake: { code: "RETAKE_EQUIPMENT", atMs: 5, by: "Test Assessor" }, audit: [{ code: "AUDIT_RETAKE", params: { n: 1, why: "RETAKE_EQUIPMENT" }, valid: false }] });
  const second = att(null, { replaces: 1 });
  await loadState(page, { ...seedState({ lang: "en", testKey: "sit_ups", results: { "1:sit_ups": { ...second, attemptsHistory: [set, second] } } }), route: "report" });
  await expect(page.locator("#retakesBox")).toContainText("Attempt 1 set aside by the assessor: retake, not a fair opportunity (Equipment or marking fault");
  await expect(page.locator("#retakesBox")).toContainText("Replaced by attempt 2");
});
