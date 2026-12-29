// Sit and Reach capture screen: the assessor's tick box for what the phone cannot see from the front (straight knees,
// shoes off).
// It is on the screen, in both languages, and starts unticked for every attempt (the result stays amber until it is
// ticked; see the scorer tests).
// Synthetic athlete only; fake camera; no footage is opened.
import { test, expect } from "../helpers/fixtures.mjs";
import { STATE_KEY } from "../helpers/app.mjs";

test.use({
  permissions: ["camera"],
  launchOptions: {
    args: [
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
      "--autoplay-policy=no-user-gesture-required",
    ],
  },
});

for (const lang of /** @type {const} */ (["en", "hi"])) {
  test(`the Sit and Reach capture screen asks the assessor to confirm bare feet and straight knees, unticked (${lang})`, async ({
    page,
  }) => {
    await page.goto("/index.html");
    await page.evaluate(
      ([k, l]) =>
        localStorage.setItem(
          k,
          JSON.stringify({
            lang: l,
            route: "cell",
            sequencing: "ATHLETE_WISE",
            cameraDistanceM: 2.5,
            calib: {},
            assessor: "Test Assessor",
            athletes: [
              {
                id: 1,
                name: "Sample Athlete",
                age: 16,
                gender: "M",
                consent: {
                  v: 2,
                  at: Date.now(),
                  signer: "Sample Athlete",
                  rel: "self",
                  minor: false,
                  items: { assess: true, video: true, data: true, parent_height: false, location: false },
                },
              },
            ],
            selectedAthleteId: 1,
            selectedTestKey: "sit_and_reach",
            results: {},
            session: {
              mode: "COACH",
              athleteIds: [1],
              startedAt: Date.now(),
              date: new Date().toISOString().slice(0, 10),
            },
          }),
        ),
      /** @type {const} */ ([STATE_KEY, lang]),
    );
    await page.reload();
    await page.locator("#btnOpenCamera").click();
    const box = page.locator("#chkSrSetup");
    await expect(box).toBeVisible();
    await expect(box, "the assessor ticks it for each attempt").not.toBeChecked();
    await expect(page.locator("label", { has: box })).toContainText(
      lang === "en" ? /Shoes are off.*knees stay straight/ : /जूते उतरे.*घुटने सीधे/,
    );
  });
}
