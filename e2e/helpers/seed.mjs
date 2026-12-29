// The saved state a test starts from: one adult-or-minor athlete with a signed consent, a coach session, the camera
// station of one test open.
// Written exactly as the app stores it (see camera-sprint.spec.mjs, which uses the same shape).
import { STATE_KEY } from "./app.mjs";

/** @typedef {import("@playwright/test").Page} Page */

/**
 * @param {{lang: "en"|"hi", testKey: string, results?: Record<string, object>, calib?: Record<string, object>}} o
 */
export function seedState(o) {
  const now = Date.now();
  return {
    resultSchema: 2,
    lang: o.lang,
    route: "cell",
    sequencing: "ATHLETE_WISE",
    cameraDistanceM: 2.5,
    lastRefCm: 29.7,
    boxZeroCm: 23,
    calib: o.calib ?? {},
    assessor: "Test Assessor",
    athletes: [
      {
        id: 1,
        name: "Sample Athlete",
        age: 16,
        gender: "M",
        consent: {
          v: 2,
          at: now,
          signer: "Sample Athlete",
          rel: "self",
          minor: false,
          items: { assess: true, video: true, data: true, parent_height: false, location: false },
        },
      },
    ],
    selectedAthleteId: 1,
    selectedTestKey: o.testKey,
    results: o.results ?? {},
    session: { mode: "COACH", athleteIds: [1], startedAt: now, date: new Date(now).toISOString().slice(0, 10) },
  };
}

/**
 * One saved Height result, as the app stores an accepted recording (the same entry as seedResult in app.mjs, with the
 * value given).
 * @param {number} cm
 */
export function heightResult(cm) {
  const entry = {
    valid: true,
    value: cm,
    unit: "cm",
    confidence: "GREEN",
    reasons: [],
    method: { code: "METHOD_MANUAL_ENTRY" },
    audit: [],
  };
  return { "1:height": { ...entry, attemptsHistory: [{ ...entry }] } };
}

/**
 * A Height result the camera measured in this session (a recording made a minute after the session began), as the
 * sit-ups' heel check needs for its scale:
 * the camera method, the recording's time, the session of the seeded state. (`heightResult` above is a typed entry,
 * which that check does not accept.)
 * @param {number} cm
 */
export function measuredHeightResult(cm) {
  const entry = {
    valid: true,
    value: cm,
    unit: "cm",
    confidence: "GREEN",
    reasons: [],
    method: { code: "METHOD_HEIGHT_WALL" },
    audit: [],
    video: { decl: { at: Date.now() + 60_000 } },
  };
  return { "1:height": { ...entry, attemptsHistory: [{ ...entry }] } };
}

/**
 * Writes the state into the page's storage and reloads, so the app starts from it (the page must have been opened
 * once for the storage to exist).
 * @param {Page} page @param {object} state
 */
export async function loadState(page, state) {
  await page.goto("/index.html");
  await page.evaluate(
    ([k, s]) => localStorage.setItem(String(k), JSON.stringify(s)),
    /** @type {[string, object]} */ ([STATE_KEY, state]),
  );
  await page.reload();
}

/**
 * The size of one stored video in the app's media store (IndexedDB bfa_media), or null when the key is not there.
 * @param {Page} page @param {string} key
 * @returns {Promise<number|null>}
 */
export async function storedVideoSize(page, key) {
  return page.evaluate(
    k =>
      new Promise(resolve => {
        const r = indexedDB.open("bfa_media", 1);
        r.onsuccess = () => {
          const g = r.result.transaction("media", "readonly").objectStore("media").get(k);
          g.onsuccess = () => resolve(g.result && g.result.blob ? g.result.blob.size : null);
        };
      }),
    key,
  );
}
