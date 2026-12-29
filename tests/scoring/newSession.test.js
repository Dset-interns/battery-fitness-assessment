// A new assessment starts every test empty and loses nothing (src/scoring/newSession.js).
import { describe, it, expect } from "vitest";
import { assessedToday, setAsideEarlier, historyForServer, earlierCount } from "@src/scoring/newSession.js";
import { attemptsView, appendAttempt, cellResult, markRetake } from "@src/scoring/attempts.js";
import { recountResults } from "@src/scoring/recount.js";
import { syncAttempts } from "@src/sync/attemptRows.js";
import { planUpload } from "@src/sync/uploadPlan.js";
import { migrateState } from "@src/storage/migrate.js";
import { sessionAskHtml } from "@src/ui/screens/sessionAsk.js";

const a = (/** @type {number} */ value, /** @type {Record<string, any>} */ o = {}) => ({
  valid: true,
  value,
  unit: "cm",
  confidence: "GREEN",
  reasons: [],
  method: { code: "M" },
  audit: [],
  atMs: 1,
  ...o,
});
const cell = (/** @type {string} */ k, /** @type {any[]} */ h, n = Infinity) =>
  /** @type {any} */ (cellResult(k, h, n));
const permittedOf = (/** @type {string} */ k) => (k.endsWith("height") ? Infinity : 3);
const S = { startedAt: 10, date: "2026-12-23" };
const start = (/** @type {Record<string, any>} */ r, ids = [1], atMs = 99) =>
  setAsideEarlier(r, ids, { session: S, atMs, permittedOf });

describe("starting a new assessment", () => {
  const before = {
    "1:height": cell("height", [a(148), a(150)]),
    "1:vertical_jump": cell("vertical_jump", [a(30), a(35), a(33)], 3),
    "2:height": cell("height", [a(160)]),
  };
  it("the athlete's tests are empty again, with all their attempts back; another athlete is untouched; the old state is not changed", () => {
    const copy = structuredClone(before),
      r = start(before);
    expect(before).toEqual(copy);
    expect(r["2:height"]).toBe(before["2:height"]);
    for (const k of ["1:height", "1:vertical_jump"]) {
      expect(r[k]).toMatchObject({ valid: false, value: null, earlierOnly: true });
      expect(attemptsView(r[k].attemptsHistory, permittedOf(k))).toMatchObject({
        slotsUsed: 0,
        canRecord: true,
        awaiting: null,
      });
    }
  });
  it("nothing is lost: every old attempt keeps its number, value and video, and says which assessment it came from", () => {
    const h = start(before)["1:vertical_jump"].attemptsHistory;
    expect(h.map((/** @type {any} */ x) => x.value)).toEqual([30, 35, 33]);
    expect(h[1].earlier).toEqual({ date: S.date, startedAt: S.startedAt, atMs: 99 });
    const ap = appendAttempt(h, a(20), 3);
    if (!ap.ok) throw new Error("no slot");
    expect(ap.no).toBe(4); // numbers go on: a new video cannot replace an old one
    expect(cell("vertical_jump", ap.history, 3).value).toBe(20); // the old, better jump does not count here
    expect(earlierCount(ap.history)).toBe(3);
  });
  it("an attempt waiting for its retake in the old assessment asks for nothing in the new one", () => {
    const m = markRetake([a(30)], 1, "RETAKE_EQUIPMENT", { atMs: 1, by: "C" });
    if (!m.ok) throw new Error(m.code);
    expect(
      attemptsView(
        start({ "1:vertical_jump": cell("vertical_jump", m.history, 3) })["1:vertical_jump"].attemptsHistory,
        3,
      ).awaiting,
    ).toBeNull();
  });
  it("starting twice leaves the older marks alone, and the state survives being loaded again", () => {
    const once = start(before),
      twice = start(once, [1], 200);
    expect(twice["1:height"]).toBe(once["1:height"]);
    const back = migrateState(/** @type {any} */ ({ resultSchema: 2, results: structuredClone(once) }), () => {});
    expect(back.results["1:height"].attemptsHistory[0].earlier).toEqual({
      date: S.date,
      startedAt: S.startedAt,
      atMs: 99,
    });
    expect(recountResults(once, permittedOf).changes).toEqual([]);
  });
});

describe("the server", () => {
  const permitted = 3,
    h = start({ "1:vertical_jump": cell("vertical_jump", [a(30), a(35)], 3) })["1:vertical_jump"].attemptsHistory,
    log = () => {
      throw new Error("cut");
    };
  it("keeps the last assessment's result until this one has one: starting never wipes it", () => {
    expect(syncAttempts(1, "vertical_jump", h, permitted, log).map(x => x.value)).toEqual([30, 35]);
    expect(
      planUpload(
        {
          vertical_jump: {
            valid: false,
            attemptsHistory: h.map((/** @type {any} */ x, /** @type {number} */ i) => ({
              ...x,
              video: { key: "v" + (i + 1) },
            })),
          },
        },
        { permitted: () => 3 },
      ).items[0],
    ).toMatchObject({ attemptNo: 2, key: "v2" });
  });
  it("then sends the old ones as not valid, with the reason, so they cannot be picked", () => {
    const rows = syncAttempts(1, "vertical_jump", [...h, a(20)], permitted, log);
    expect(rows.map(x => [x.attempt_no, x.valid, x.value])).toEqual([
      [1, false, null],
      [2, false, null],
      [3, true, 20],
    ]);
    expect(rows[0].reasons).toEqual([{ code: "ATTEMPT_EARLIER", params: {} }]);
  });
  it("of several earlier assessments only the last comes back", () => {
    const two = [
      { ...a(50), earlier: { date: null, startedAt: null, atMs: 1 } },
      { ...a(30), earlier: { date: null, startedAt: null, atMs: 2 } },
    ];
    expect(historyForServer(two, 3).map(x => !!x.earlier)).toEqual([true, false]);
  });
});

describe("asking first", () => {
  const results = { "1:height": cell("height", [a(148)]) };
  it("only for athletes with a result in the assessment running today", () => {
    expect(assessedToday({ session: S, results }, [1, 2], S.date)).toEqual([1]);
    expect(assessedToday({ session: S, results }, [1], "2026-12-24")).toEqual([]);
    expect(assessedToday({ session: S, results: start(results) }, [1], S.date)).toEqual([]);
    expect(assessedToday({ session: null, results }, [1], S.date)).toEqual([]);
  });
  it("the question offers both, in one short line (no explanation, owner 27 Dec 2026)", () => {
    for (const lang of ["en", "hi"]) {
      const h = sessionAskHtml({ lang });
      expect(h).toMatch(/k-main" data-act="continuesession"/);
      expect(h).toContain('data-act="freshsession"');
      expect(h).not.toContain("<p>");
    }
  });
});
