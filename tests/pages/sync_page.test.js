// Background sync on the page: wiring that the browser test (e2e/tests/sync-auto.spec.mjs) cannot reach, such as the camera screen. The rules themselves are in
// tests/sync/*.test.js and run against the real backend; the page's behaviour with a real server is in the browser spec.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const page = fs.readFileSync(path.resolve(import.meta.dirname, "../../ios/iphone-pwa/index.html"), "utf8");
const sw = fs.readFileSync(path.resolve(import.meta.dirname, "../../ios/iphone-pwa/sw.js"), "utf8");
/** The text of one function of the page, from its declaration to the next declaration at the same indent. @param {string} name */
const fn = name => { const i = page.indexOf(`function ${name}(`); expect(i, name).toBeGreaterThan(0); const j = page.indexOf("\n    function ", i + 10), k = page.indexOf("\n    async function ", i + 10), l = page.indexOf("\n    const ", i + 10); return page.slice(i, Math.min(...[j, k, l].filter(x => x > 0))); };

describe("the sync the page runs", () => {
  it("imports the runner, the media planner, the fingerprint and the queue, and the service worker ships them", () => {
    for (const m of ["runner", "mediaItems", "fingerprint", "queue"]) {
      expect(page).toMatch(new RegExp(`from "\\./src/sync/${m}\\.js"`));
      expect(sw, m).toContain(`"src/sync/${m}.js"`);
    }
  });
  it("no longer calls the whole-file upload, and the old function is gone", () => {
    expect(page).not.toMatch(/\/v1\/media/);
    expect(page).not.toMatch(/uploadMedia/);
  });
  it("never runs on the camera screen: the run stops there, the timer does not start one, and an upload in progress stops between chunks", () => {
    expect(fn("syncDeps")).toMatch(/shouldStop: \(\) => state\.route === "capture"/);
    expect(fn("syncTick")).toMatch(/state\.route === "capture"/);
    expect(fs.readFileSync(path.resolve(import.meta.dirname, "../../ios/iphone-pwa/src/sync/runner.js"), "utf8")).toContain("shouldStop: d.shouldStop");
  });
  it("starts when the phone comes back online, on a timer, a few seconds after a result is saved, and once at the start", () => {
    expect(page).toMatch(/window\.addEventListener\("online", onlineAgain\);/);
    expect(page).toMatch(/setInterval\(syncTick, SYNC_TICK_MS\);/);
    expect(page).toMatch(/scheduleSync\(8_000\);/);
    expect(page).toMatch(/if \(!notSaved\) scheduleSync\(SYNC_AFTER_RESULT_MS\);/);
    expect(fn("onlineAgain")).toMatch(/reconnected\(state\.sync\.queue, Date\.now\(\)\)/);      // what only waited for the network is brought forward
    expect(fn("onlineAgain")).toMatch(/reconnectRuns\(\)[\s\S]*scheduleSync\(first\);\s*scheduleSync\(last, "reconnect"\)/);      // the numbers are tested in tests/sync/schedule.test.js (fake clock); this only checks the page uses them
    expect(fn("syncRun")).toMatch(/delayAfterRun\(\{ outcome: r\.outcome, queue: state\.sync\.queue, now: Date\.now\(\) \}\)[\s\S]*scheduleSync\(again\)/);
  });
  it("the timer and the automatic runs respect the assessor's switch and a missing server address or key", () => {
    expect(fn("scheduleSync")).toMatch(/if \(!syncOn\(\) \|\| !state\.sync\.auto\) return;/);
    expect(fn("syncTick")).toMatch(/!syncOn\(\) \|\| !state\.sync\.auto \|\| VW\.syncing/);
    expect(fn("syncRun")).toMatch(/if \(VW\.syncing \|\| !syncOn\(\)\) return;\s*if \(!manual && !state\.sync\.auto\) return;/);
  });
  it("only one run at a time, and a failure is logged and never leaves the flag set", () => {
    const r = fn("syncRun");
    expect(r).toMatch(/VW\.syncing = true;/);
    expect(r).toMatch(/finally \{ VW\.syncing = false;/);
    expect(r).toMatch(/logEvent\("error", "SYNC_RUN_FAILED"/);
  });
  it("registers the signing key before the results, and treats a refused key and a conflicting key differently", () => {
    const k = fn("registerSigningKey");
    expect(k).toMatch(/\/v1\/devices\/\$\{encodeURIComponent\(state\.deviceId\)\}\/signing-key/);
    expect(k).toMatch(/if \(res\.status === 401 \|\| res\.status === 403\) return \{ ok: false, auth: true \};/);
    expect(k).toMatch(/if \(res\.status === 409\) return \{ ok: false, code: "KEY_CONFLICT" \};/);
    expect(k).toMatch(/if \(!bridge \|\| typeof bridge\.ensureSigningKey !== "function"\) return \{ ok: true \};/);      // a browser has no Keystore: results only
  });
  it("sends only videos when the assessor ticked the media option, and only the athletes that have a server id and a signed consent", () => {
    const d = fn("syncDeps");
    expect(d).toMatch(/mediaCandidates: \(\) => !state\.sync\.media \? \[\]/);
    expect(d).toMatch(/athletesToSync\(state\.athletes\)\.filter\(a => state\.sync\.uids\[a\.id\]\)/);
    expect(d).toMatch(/permitted: k => permittedAttempts\(rules\(a\), k\)\.count/);
  });
  it("marks the upload and saves it BEFORE the local copy is freed, and frees it only when the assessor chose that and the server's confirmation matched", () => {
    const u = fn("syncDeps");
    const marked = u.indexOf("markUploaded({ results: testResultsOf({ id: item.athleteId }) }, item, { now: Date.now() });");
    const guarded = u.indexOf("if (!persist() || !(mayDeleteLocal && item.kind === \"video\" && state.sync.deleteAfter)) return false;");
    const removed = u.indexOf("await VDB.del(String(item.key));");
    expect(marked).toBeGreaterThan(0);
    expect(guarded).toBeGreaterThan(marked);
    expect(removed).toBeGreaterThan(guarded);
    expect(u).toMatch(/localDeleted: true/);
    expect(u).toMatch(/catch \(e\) \{ logEvent\("warn", "SYNC_LOCAL_DELETE_FAILED"[^}]*\}\); return false; \}/);      // a failed delete is logged and the phone keeps the file
  });
  it("the delete-after-sync setting is off by default, also for a state saved before it existed", () => {
    expect(page).toMatch(/if \(state\.sync\.deleteAfter === undefined\) state\.sync\.deleteAfter = false;/);
    expect(page).toMatch(/state\.sync = \{ url: "", key: "", media: false, last: null, uids: \{\} \}/);      // a new phone: nothing is sent until the assessor sets it up
  });
  it("removing an athlete drops what was queued for them and queues the withdrawal on the server (the athlete's server id is read BEFORE it is forgotten)", () => {
    const r = page.slice(page.indexOf("async function removeAthlete(id)"), page.indexOf("function removeModal()"));
    const read = r.indexOf("const serverUid = "), forget = r.indexOf("delete state.sync.uids[id];"), enq = r.indexOf("queueAfterRemoval(state.sync.queue || [], id, serverUid)");
    expect(read).toBeGreaterThan(0);
    expect(forget).toBeGreaterThan(read);
    expect(enq).toBeGreaterThan(forget);
    expect(r).toMatch(/removalBlocked\(\{ syncing: !!VW\.syncing \}\)/);      // the rule itself is tested by behaviour in tests/sync/removal.test.js
    expect(page).toMatch(/batchSentEffects\(sent, new Set\(state\.athletes\.map\(a => a\.id\)\)\)/);
    expect(r).toMatch(/if \(serverUid\) scheduleSync\(1_500\);/);
  });
  it("a video that was deleted from the phone is not offered for download and says so", () => {
    expect(page).toMatch(/x\.video\.localDeleted \? t\("Video uploaded; deleted from this phone"/);
    expect(page).toMatch(/\$\{x\.video\.sizeBytes && !x\.video\.localDeleted \? `<button class="k-btn k-link"/);
  });
  it("both languages for every new screen text of the sync card", () => {
    for (const en of ["Send automatically when this phone is online", "After the server has confirmed a video, delete it from this phone to free space", "Everything is sent.", "The server refused the key. Check the device key.",
      "No connection. It will be sent when this phone is online.", "waiting to be sent", "could not be sent", "In the queue", "Video uploaded; deleted from this phone"]) {
      expect(page, en).toMatch(new RegExp(`t\\("${en.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}", "[^"]*[ऀ-ॿ][^"]*"`));
    }
  });
  it("the sync button keeps its pre-check for athletes with a signed consent, and also runs when only a withdrawal is waiting", () => {
    const h = page.slice(page.indexOf("syncnow: async () => {"), page.indexOf("dlmedia: el =>"));
    expect(h).toContain("athletesToSync(state.athletes)");
    expect(h).toMatch(/if \(!list\.length && !state\.sync\.queue\.length\)/);
    expect(h).toMatch(/await syncRun\(true\)/);
  });
});

describe("a withdrawal that is still waiting (sync fix T1)", () => {
  it("the sync card shows a banner, in both languages, while the server has not confirmed a withdrawal, and none otherwise", () => {
    const card = fn("syncCardH");
    expect(card).toMatch(/withdrawalsWaiting\(state\.sync\.queue\)/);
    expect(card).toMatch(/wdWait \? `<div class="note am" role="status" id="syncWithdrawBanner">/);
    expect(card).toMatch(/asked for their data to be erased[\s\S]*एथलीट ने अपना डेटा हटाने को कहा है/);
    expect(page).toMatch(/import \{[^}]*withdrawalsWaiting[^}]*\} from "\.\/src\/sync\/queue\.js"/);
  });
});

describe("the server address (owner decision 11 Dec: TLS for any non-local server)", () => {
  it("the page uses only an address that src/sync/serverUrl.js accepts, and shows the refusal in both languages instead of sending (the rule itself is tested by behaviour in tests/sync/serverUrl.test.js)", () => {
    expect(page).toMatch(/const syncUrl = \(\) => \{ const c = checkServerUrl\(state\.sync\.url\); return c\.ok \? c\.url : ""; \};/);
    expect(fn("syncStatusText")).toMatch(/refused \? t\(refused\.en, refused\.hi\)/);
    for (const act of ["synctest", "syncnow"]) expect(page.slice(page.indexOf(`${act}: async () => {`), page.indexOf(`${act}: async () => {`) + 400), act).toMatch(/syncUrlRefusal\(\)/);
  });
});

describe("an athlete the server refused is remembered by fingerprint and reported (senior round 2, R2-5)", () => {
  const page = fs.readFileSync(path.resolve(import.meta.dirname, "../../ios/iphone-pwa/index.html"), "utf8");
  it("the automatic run leaves a refused athlete alone, Sync now does not", () => {
    expect(page).toMatch(/function syncDeps\(manual = false\)/);
    expect(page).toMatch(/changedAthletes: \(\) => athletesForRun\(/);
    expect(page).toMatch(/runSync\(syncDeps\(manual\)\)/);
  });
  it("the refusal is remembered after a batch and forgotten when the athlete is accepted or removed", () => {
    expect(page).toMatch(/Object\.assign\(state\.sync\.refused, rf\.remember\); for \(const id of rf\.forget\) delete state\.sync\.refused\[id\]/);
    expect(page).toMatch(/if \(state\.sync\.refused\) delete state\.sync\.refused\[id\]/);
  });
  it("a run with refusals never says everything is sent", () => {
    expect(page).toMatch(/refusalSummary\(r\.rejected \|\| \[\]\)[\s\S]{0,400}return setSyncMsg\([\s\S]{0,500}if \(manual\) setSyncMsg\(t\("Everything is sent\./);
  });
});

describe("the field default: automatic sync and delete-after-sync are both OFF until an assessor switches them on (owner decision 11 Dec)", () => {
  const page = fs.readFileSync(path.resolve(import.meta.dirname, "../../ios/iphone-pwa/index.html"), "utf8");
  it("a phone with no saved choice starts with automatic sync off and delete-after-sync off", () => {
    expect(page).toMatch(/if \(state\.sync\.auto === undefined\) state\.sync\.auto = false;/);
    expect(page).toMatch(/if \(state\.sync\.deleteAfter === undefined\) state\.sync\.deleteAfter = false;/);
  });
  it("the sync checkboxes show the saved choice, so they are unticked on a fresh phone", () => {
    expect(page).toMatch(/data-f5b="auto" \$\{state\.sync\.auto \? "checked" : ""\}/);
  });
  it("nothing starts a run on its own while it is off (the run, the timer and the tick all read the switch)", () => {
    expect(page).toMatch(/if \(!manual && !state\.sync\.auto\) return;/);
    expect(page).toMatch(/function scheduleSync\(delay, slot = "next"\) \{ if \(!syncOn\(\) \|\| !state\.sync\.auto\) return;/);
    expect(page).toMatch(/function syncTick\(\) \{ if \(!syncOn\(\) \|\| !state\.sync\.auto/);
  });
});
