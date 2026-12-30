// Kill-the-process test: the page's process is crashed in the middle of a recording; on the next start the video is
// still there, the attempt was
// not counted, and the assessor is told. Chrome's profile (and so IndexedDB) lives in a temporary directory shared by
// the two pages.
import { chromium } from "@playwright/test";
import { test, expect } from "../../helpers/fixtures.mjs";
import { ensureFakeCameras, SPRINT } from "../../../tools/fixtures/fake_camera.mjs";
import { STATE_KEY } from "../../helpers/app.mjs";
import { PORT } from "../../port.mjs";
import { openCamera, expectCameraGoodEnough, confirmAndOpenFullScreen } from "../../helpers/capture.mjs";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const { sprint } = ensureFakeCameras();
test.setTimeout(120_000);

/** @typedef {{key: string, size: number|null, state: string|null}} MediaEntry */
/**
 * Reads the app's media store (IndexedDB bfa_media) from inside a page: every key with the size of its blob.
 * @param {import("@playwright/test").Page} page
 * @returns {Promise<MediaEntry[]>}
 */
const mediaKeys = async page =>
  /** @type {MediaEntry[]} */ (
    await page.evaluate(
      () =>
        new Promise(resolve => {
          const r = indexedDB.open("bfa_media", 1);
          r.onupgradeneeded = () => r.result.createObjectStore("media");
          r.onsuccess = () => {
            const st = r.result.transaction("media", "readonly").objectStore("media"),
              keys = st.getAllKeys(),
              vals = st.getAll();
            vals.onsuccess = () =>
              resolve(
                /** @type {IDBValidKey[]} */ (keys.result).map((k, i) => ({
                  key: String(k),
                  size: vals.result[i] && vals.result[i].blob ? vals.result[i].blob.size : null,
                  state: (vals.result[i] && vals.result[i].state) || null,
                })),
              );
          };
        }),
    )
  );

for (const lang of /** @type {const} */ (["en", "hi"])) {
  test(`the process is killed in the middle of a recording: the video is kept, the attempt is not counted, the assessor is told (${lang})`, async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bfa-kill-"));
    const args = [
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
      `--use-file-for-fake-video-capture=${sprint}`,
      "--autoplay-policy=no-user-gesture-required",
    ];
    const ctx1 = await chromium.launchPersistentContext(dir, {
      channel: "chrome",
      args,
      permissions: ["camera"],
      viewport: { width: 412, height: 860 },
      baseURL: `http://127.0.0.1:${PORT}`,
    });
    try {
      const page = await ctx1.newPage();
      await page.goto(`http://127.0.0.1:${PORT}/index.html`);
      await page.evaluate(
        ([k, l, lines]) =>
          localStorage.setItem(
            k,
            JSON.stringify({
              lang: l,
              route: "cell",
              sequencing: "ATHLETE_WISE",
              cameraDistanceM: 2.5,
              calib: {},
              assessor: "Test Assessor",
              trackLines: { sprint_30m: lines },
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
              selectedTestKey: "sprint_30m",
              results: {},
              session: {
                mode: "COACH",
                athleteIds: [1],
                startedAt: Date.now(),
                date: new Date().toISOString().slice(0, 10),
              },
            }),
          ),
        /** @type {const} */ ([STATE_KEY, lang, { startX: SPRINT.startX, finishX: SPRINT.finishX }]),
      );
      await page.reload();
      await openCamera(page);
      await expectCameraGoodEnough(page);
      await confirmAndOpenFullScreen(page);
      await page.locator("#jrGo").click();
      // wait until at least two pieces are on disk (the recorder emits one about every second; under the load of the
      // frame analysis it can be every few seconds), then kill the page's process
      await expect
        .poll(async () => (await mediaKeys(page)).filter(k => k.key.startsWith("c:")).length, { timeout: 20_000 })
        .toBeGreaterThanOrEqual(2);
      const before = (await mediaKeys(page)).filter(k => k.key.startsWith("c:"));
      expect((await mediaKeys(page)).some(k => k.key.startsWith("j:"))).toBe(true); // the journal says a recording is in progress
      const cdp = await ctx1.newCDPSession(page);
      const crashed = page.waitForEvent("crash", { timeout: 15_000 });
      void cdp.send("Page.crash").catch(() => undefined); // the command never answers: the page's process is gone
      await crashed;
      const piecesWritten = before.reduce((a, k) => a + (k.size ?? 0), 0);
      expect(piecesWritten).toBeGreaterThan(0);

      // the next start, in the same profile
      const page2 = await ctx1.newPage();
      /** @type {string[]} */ const errors = [];
      page2.on("pageerror", e => errors.push(e.message));
      await page2.goto(`http://127.0.0.1:${PORT}/index.html`);
      await expect(page2.locator("body")).toContainText(lang === "en" ? /unfinished recording/ : /अधूरी रिकॉर्डिंग/, {
        timeout: 15_000,
      });
      await expect.poll(async () => (await mediaKeys(page2)).filter(k => k.key.startsWith("v:")).length).toBe(1);
      const after = await mediaKeys(page2);
      const video = after.find(k => k.key.startsWith("v:"));
      expect(video?.size ?? 0, "the recovered video holds every piece that had been written").toBeGreaterThanOrEqual(
        piecesWritten,
      );
      expect(
        after.filter(k => k.key.startsWith("c:")),
        "no pieces are left behind",
      ).toEqual([]);
      expect(
        after.filter(k => k.key.startsWith("j:")),
        "no journal is left behind",
      ).toEqual([]);
      const state = await page2.evaluate(k => JSON.parse(localStorage.getItem(k) || "null"), STATE_KEY);
      expect(state.results["1:sprint_30m"], "the attempt was not counted").toBeUndefined();
      expect(state.recoveredRecordings).toHaveLength(1);
      expect(state.recoveredRecordings[0]).toMatchObject({
        athleteId: 1,
        testKey: "sprint_30m",
        from: "joined_pieces",
      });
      expect(errors).toEqual([]);

      // and a second start finds nothing more to recover
      await page2.reload();
      await expect.poll(async () => (await mediaKeys(page2)).filter(k => k.key.startsWith("v:")).length).toBe(1);
      expect(
        (await page2.evaluate(k => JSON.parse(localStorage.getItem(k) || "null"), STATE_KEY)).recoveredRecordings,
      ).toHaveLength(1);
    } finally {
      await Promise.race([ctx1.close(), new Promise(r => setTimeout(r, 15_000))]);
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
}
