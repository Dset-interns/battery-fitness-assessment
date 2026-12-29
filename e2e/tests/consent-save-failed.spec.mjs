// Registering an athlete and signing a consent while the phone's storage refuses the state (job consent-save, CTO
// re-gate R1 / T13), in the real UI.
// What the assessor sees and what is stored:
//   - the athlete is not registered: the form stays, the message says so, the stored state has no such athlete; with
// the storage working again the same form saves;
//   - the consent is not recorded: no "Consent recorded", the pad is empty again, the athlete in the stored state has
// no consent, the stored signature image is removed,
//     and with the storage working again signing again records it;
//   - an athlete registered from the setup screen and not yet consented (backed out, or the consent could not be
// saved) is not counted as selected and
//     is not in the stored session's athleteIds (senior review round 1, MAJOR 1).
// The storage failure is made by the test: an init script makes Storage.prototype.setItem throw QuotaExceededError
// for the state key while window.__failSave is true.
// Synthetic names only; no camera, no video. Nothing in ios/ is changed.
import { test, expect } from "../helpers/fixtures.mjs";
import { openApp, loginAssessor, readState, registerAthlete, signConsent, STATE_KEY } from "../helpers/app.mjs";

test.setTimeout(90_000);

/** @param {import("@playwright/test").Page} page */
async function failableStorage(page) {
  await page.addInitScript(() => {
    const real = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (/** @type {any} */ (window).__failSave && String(k).startsWith("sai_ios_state_v5"))
        throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
      return real.call(this, k, v);
    };
  });
}
/** @param {import("@playwright/test").Page} page @param {boolean} on */
const failSave = (page, on) =>
  page.evaluate(v => {
    /** @type {any} */ (window).__failSave = v;
  }, on);

/** Every key of the app's media store. @param {import("@playwright/test").Page} page */
const mediaKeys = page =>
  page.evaluate(
    () =>
      new Promise(resolve => {
        const r = indexedDB.open("bfa_media", 1);
        r.onsuccess = () => {
          const ks = r.result.transaction("media", "readonly").objectStore("media").getAllKeys();
          ks.onsuccess = () => resolve(/** @type {IDBValidKey[]} */ (ks.result).map(String));
        };
        r.onerror = () => resolve([]);
      }),
  );

/** @param {import("@playwright/test").Page} page */
async function fillRegistration(page) {
  await page.locator('[data-act="newgroup"]').click();
  await page.locator('[data-act="addath"]').click();
  await expect(page.locator("#f-name")).toBeVisible();
  await page.locator("#f-name").fill("Test Adult");
  await page.locator("#f-age").fill("20");
  await page.locator('[data-act="reg"][data-k="g"][data-v="Female"]').click();
  await page.locator("#f-sch").fill("Synthetic School");
  await expect(page.locator("#btnSaveAth")).toBeEnabled();
}
/**
 * Ticks the three statements and draws a signature; does not press the save button.
 * @param {import("@playwright/test").Page} page
 */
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

test("an athlete that cannot be saved is not registered: the form stays, the message says so, nothing is stored; with the storage working again it saves", async ({
  page,
  watch,
}) => {
  await failableStorage(page);
  await openApp(page);
  await loginAssessor(page, "Test Assessor");
  await fillRegistration(page);
  const before = ((await readState(page))?.athletes ?? []).map((/** @type {{name: string}} */ a) => a.name);
  await failSave(page, true);
  await page.locator("#btnSaveAth").click();
  await expect(page.locator(".toast:not(.mo-out)")).toContainText(/athlete could not be saved on this phone/);
  await expect(page.locator("#sigpad"), "no consent screen: nobody was registered").toHaveCount(0);
  await expect(page.locator("#f-name"), "the form is still there with what was typed").toHaveValue("Test Adult");
  expect(
    ((await readState(page))?.athletes ?? []).map((/** @type {{name: string}} */ a) => a.name),
    "nothing new stored",
  ).toEqual(before);
  expect(before).not.toContain("Test Adult");

  await failSave(page, false);
  await page.locator("#btnSaveAth").click();
  await expect(page.locator("#sigpad")).toBeAttached();
  await expect
    .poll(async () => ((await readState(page))?.athletes ?? []).map((/** @type {{name: string}} */ a) => a.name))
    .toEqual([...before, "Test Adult"]);
  expect(watch.errors).toEqual([]);
});

test("a consent that cannot be saved is not recorded: no 'Consent recorded', no consent stored, the signature image removed; signing again with the storage working records it", async ({
  page,
  watch,
}) => {
  await failableStorage(page);
  await openApp(page);
  await loginAssessor(page, "Test Assessor");
  await fillRegistration(page);
  await page.locator("#btnSaveAth").click();
  await expect(page.locator("#sigpad")).toBeAttached();
  await expect
    .poll(async () =>
      ((await readState(page))?.athletes ?? []).some((/** @type {{name: string}} */ a) => a.name === "Test Adult"),
    )
    .toBe(true);

  await fillConsent(page);
  await failSave(page, true);
  await page.locator("#btnConsent").click();
  await expect(page.locator(".toast:not(.mo-out)")).toContainText(/consent could not be saved on this phone/);
  await expect(page.locator("body")).not.toContainText(/Consent recorded/);
  await expect(page.locator("#sigpad"), "still on the consent screen").toBeAttached();
  await expect(page.locator("#btnConsent"), "the pad is empty again, so the assessor signs again").toBeDisabled();
  const stored = await page.evaluate(k => JSON.parse(localStorage.getItem(k) || "null"), STATE_KEY);
  expect(
    stored.athletes.find((/** @type {{name: string}} */ a) => a.name === "Test Adult").consent,
    "no consent stored",
  ).toBeUndefined();
  await expect
    .poll(async () => /** @type {string[]} */ (await mediaKeys(page)).filter(k => k.startsWith("s:")), {
      message: "the stored signature image is removed",
    })
    .toEqual([]);

  await failSave(page, false);
  await fillConsent(page);
  await page.locator("#btnConsent").click();
  await expect(page.locator("#sigpad")).toHaveCount(0);
  await expect
    .poll(
      async () =>
        (await readState(page))?.athletes.find((/** @type {{name: string}} */ a) => a.name === "Test Adult")?.consent
          ?.signer,
    )
    .toBe("Test Adult");
  expect(watch.errors).toEqual([]);
});

const FIRST = { name: "First Adult", age: 22, gender: /** @type {const} */ ("Female"), school: "Synthetic School" };
const SECOND = { name: "Second Adult", age: 24, gender: /** @type {const} */ ("Male"), school: "Synthetic School" };
const startButton = (/** @type {import("@playwright/test").Page} */ page) =>
  page.locator('.sn-new [data-act="startsession"]');
const selected = (/** @type {import("@playwright/test").Page} */ page) => page.locator(".sn-new h2");

/**
 * Registers and consents the first athlete from home (back on the setup screen), then registers the second from
 * the setup screen; the consent screen is open.
 */
async function secondAthleteAtConsent(/** @type {import("@playwright/test").Page} */ page) {
  await failableStorage(page);
  await openApp(page);
  await loginAssessor(page, "Test Assessor");
  await registerAthlete(page, FIRST, "home");
  await signConsent(page);
  await expect(selected(page)).toHaveText("1 selected");
  await expect(
    page.locator(".toast"),
    "the 'Consent recorded' message has gone (its timer redraws the screen)",
  ).toHaveCount(0);
  await registerAthlete(page, SECOND, "setup");
}

test("an athlete registered from the setup screen who backs out of the consent is not counted and not started in the session", async ({
  page,
  watch,
}) => {
  await secondAthleteAtConsent(page);
  await page.locator('[data-act="back"]').click();
  await expect(page.locator(".at-r", { hasText: "Second Adult" })).toContainText(/Sign consent/);
  await expect(selected(page), "only the consented athlete is counted").toHaveText("1 selected");
  await expect(startButton(page)).toBeEnabled();
  await startButton(page).click();
  await expect(page.locator('[role="progressbar"]')).toBeVisible();
  const s = await readState(page);
  const first = s.athletes.find((/** @type {{name: string}} */ a) => a.name === FIRST.name),
    second = s.athletes.find((/** @type {{name: string}} */ a) => a.name === SECOND.name);
  expect(second, "the second athlete is registered").toBeTruthy();
  expect(second.consent, "and has no consent").toBeUndefined();
  expect(s.session.athleteIds, "the stored session has only the consented athlete").toEqual([first.id]);
  expect(watch.errors).toEqual([]);
});

test("an athlete whose consent could not be saved is not counted and not started in the session", async ({
  page,
  watch,
}) => {
  await secondAthleteAtConsent(page);
  await fillConsent(page);
  await failSave(page, true);
  await page.locator("#btnConsent").click();
  await expect(page.locator(".toast:not(.mo-out)")).toContainText(/consent could not be saved on this phone/);
  await failSave(page, false);
  await page.locator('[data-act="back"]').click();
  await expect(page.locator(".at-r", { hasText: "Second Adult" })).toContainText(/Sign consent/);
  await expect(selected(page)).toHaveText("1 selected");
  await startButton(page).click();
  await expect(page.locator('[role="progressbar"]')).toBeVisible();
  const s = await readState(page);
  const first = s.athletes.find((/** @type {{name: string}} */ a) => a.name === FIRST.name);
  expect(s.session.athleteIds).toEqual([first.id]);
  expect(watch.errors).toEqual([]);
});

test("an athlete registered from the setup screen and then consented is counted and started (the consent-return path picks it)", async ({
  page,
  watch,
}) => {
  await secondAthleteAtConsent(page);
  await signConsent(page);
  await expect(selected(page)).toHaveText("2 selected");
  await startButton(page).click();
  await expect(page.locator('[role="progressbar"]')).toBeVisible();
  const s = await readState(page);
  expect(s.session.athleteIds, "both athletes").toHaveLength(2);
  const byName = (/** @type {string} */ n) => s.athletes.find((/** @type {{name: string}} */ a) => a.name === n);
  expect([byName(FIRST.name).id, byName(SECOND.name).id].sort()).toEqual([...s.session.athleteIds].sort());
  expect(byName(SECOND.name).consent, "the second athlete has its consent").toBeTruthy();
  expect(watch.errors).toEqual([]);
});

test("a screen that records a result refuses an athlete without a consent and goes to the setup screen with a message", async ({
  page,
  watch,
}) => {
  await secondAthleteAtConsent(page);
  await page.locator('[data-act="back"]').click();
  await expect(startButton(page)).toBeVisible();
  // the unconsented athlete is selected and the page is reloaded on the cell screen: the saved route is not trusted
  await page.evaluate(k => {
    const st = JSON.parse(localStorage.getItem(k) || "null");
    st.selectedAthleteId = st.athletes.find((/** @type {{consent?: object}} */ a) => !a.consent).id;
    st.route = "cell";
    st.selectedTestKey = st.selectedTestKey || "height";
    localStorage.setItem(k, JSON.stringify(st));
  }, STATE_KEY);
  // the message lasts about two seconds, so it is recorded as it appears instead of being looked for afterwards
  await page.addInitScript(() => {
    /** @type {any} */ (window).__toasts = [];
    new MutationObserver(() => {
      document.querySelectorAll(".toast").forEach(n => {
        const w = /** @type {any} */ (window);
        if (!w.__toasts.includes(n.textContent)) w.__toasts.push(n.textContent);
      });
    }).observe(document, { childList: true, subtree: true });
  });
  await page.reload();
  await expect(startButton(page), "back on the setup screen").toBeVisible();
  await expect
    .poll(() => page.evaluate(() => /** @type {any} */ (window).__toasts.join(" | ")), {
      message: "the assessor is told why",
    })
    .toMatch(/no saved consent/);
  expect((await readState(page)).route).toBe("setup");
  expect(watch.errors).toEqual([]);
});
