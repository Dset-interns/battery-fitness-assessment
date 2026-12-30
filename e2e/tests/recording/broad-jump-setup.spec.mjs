// The camera set-up of the broad jump: the measured height gives the size, and there is no line to drag (user, 28 Dec
// 2026: the app finds the start and the landing itself). The reading itself: picture-readers.spec.mjs.
import { cameraBrowser } from "../../helpers/camera.mjs";
import { test, expect } from "../../helpers/fixtures.mjs";
import { seedState, heightResult, loadState } from "../../helpers/seed.mjs";
import { installFakePose, jumpScenario } from "../../helpers/fakePose.mjs";
import { openCamera, tickDeclaration } from "../../helpers/capture.mjs";
import { expectRoundBack, expectSharedSizes } from "../../helpers/look.mjs";

test.use(cameraBrowser({ ownPose: true }));

const WORDS = {
  en: { ready: "Ready", missing: "Height missing", amber: "amber at best" },
  hi: { ready: "तैयार", missing: "ऊँचाई नहीं है", amber: "अधिकतम एम्बर" },
};
const standing = jumpScenario({
  statureCm: 170,
  pxPerCm: 2.4,
  sideOn: true,
  armAt: 900,
  armDur: 1,
  dipAt: 990,
  dipDur: 0.5,
  dipDepthCm: 14,
  upDur: 0.25,
  riseCm: 30,
  absorbDepthCm: 8,
  absorbDur: 0.5,
  jitterPx: 0,
});

for (const lang of /** @type {const} */ (["en", "hi"]))
  test(`broad jump: ready with the measured height, a warning without it, nothing to drag (${lang})`, async ({
    page,
    watch,
  }) => {
    const w = WORDS[lang];
    await installFakePose(page, standing, { drawnCamera: true });
    await loadState(page, seedState({ lang, testKey: "broad_jump", results: heightResult(170) }));
    await openCamera(page);
    await expect(page.locator("#hsPill")).toContainText(w.ready);
    await expect(page.locator("#bjHeightTxt")).toHaveText("170 cm");
    await expect(page.locator("#bjLines, #glT, #glL"), "no line to drag").toHaveCount(0);
    await expectRoundBack(page, "#hsBack");
    await expectSharedSizes(page, ".hs-top, .hs-sheet, .hs-bar");
    await expect(page.locator("#hsDone"), "no recording before the declaration").toBeDisabled();
    await tickDeclaration(page);
    await expect(page.locator("#hsDone")).toBeEnabled();

    await loadState(page, seedState({ lang, testKey: "broad_jump" }));
    await openCamera(page);
    await expect(page.locator("#hsPill")).toContainText(w.missing);
    await expect(page.locator("#hsNote")).toContainText(w.amber);
    expect(watch.errors).toEqual([]);
  });
