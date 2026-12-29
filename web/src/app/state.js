// @ts-nocheck
// The one saved state of the app, loaded and migrated at start.
import { rules } from "../protocol/active.js";
import { permittedAttempts } from "../protocol/profiles.js";
import { sitReachRules } from "../protocol/sitReach.js";
import { recountResults } from "../scoring/attempts.js";
import { todayISO } from "../shared/dates.js";
import { bindLang } from "../shared/i18n.js";
import { errText, logEvent } from "../shared/log.js";
import {
  LEGACY_BACKUP_KEY,
  LEGACY_BACKUP_MAX_CHARS,
  RESULT_SCHEMA,
  legacyBackupDecision,
  migrateState,
} from "../storage/migrate.js";

// A state saved by an earlier version holds display text in its results; migrateState turns it into codes and
// numbers (resultSchema 2, KI-007). A result that cannot be read is kept as it was and logged
// (MIGRATE_RESULT_FAILED); the raw old text is kept under a second key before the first persist() overwrites it,
// unless it is too large (KI-009).
const rawSaved = localStorage.getItem("sai_ios_state_v5");
const parsedSaved = JSON.parse(rawSaved || "null");

const saved = migrateState(parsedSaved, e => logEvent("error", "MIGRATE_RESULT_FAILED", e));

const backupDecision = legacyBackupDecision(rawSaved, parsedSaved);

if (backupDecision === "too-large")
  logEvent("warn", "MIGRATE_BACKUP_SKIPPED", { chars: rawSaved.length, max: LEGACY_BACKUP_MAX_CHARS });
else if (backupDecision === "keep" && localStorage.getItem(LEGACY_BACKUP_KEY) === null) {
  try {
    localStorage.setItem(LEGACY_BACKUP_KEY, rawSaved);
  } catch (e) {
    logEvent("warn", "MIGRATE_BACKUP_FAILED", { message: errText(e) });
  }
}

export const state = saved || {
  resultSchema: RESULT_SCHEMA,
  lang: "en",
  route: "home",
  sequencing: "ATHLETE_WISE",
  cameraDistanceM: 2.5, // Rung 4 default indoor full-body standoff distance (2.0m - 3.5m)
  lastRefCm: 29.7, // Default A4 sheet (29.7 cm) or 100 cm tape
  boxZeroCm: sitReachRules().heelLineCm, // the tape mark on the heel line (KHOJ Test 3), from src/protocol/sitReach.js
  calib: {}, // Per-station Rung 1/2 calibrations { height: { cmPerPx, refCm, refPx, method, frameW, frameH }, ... }
  athletes: [
    { id: 1, name: "Riya Aggarwal", age: 20, gender: "F" },
    { id: 2, name: "Aarav Sharma", age: 14, gender: "M" },
  ],
  selectedAthleteId: 1,
  selectedTestKey: "height",
  results: {}, // keyed by `${athleteId}:${testKey}`
};

bindLang(() => state.lang); // the shared t() reads the page's language

if (!state.cameraDistanceM || state.cameraDistanceM < 1.2 || state.cameraDistanceM > 4.5) {
  state.cameraDistanceM = 2.5;
}

if (state.boxZeroCm === undefined || state.boxZeroCm === null) state.boxZeroCm = sitReachRules().heelLineCm;

if (!state.calib) state.calib = {};

// Results made before the attempt limit existed (KHOJ: best of the permitted attempts) may hold more attempts than
// are permitted, with the score taken from one beyond them. They are recounted here, loudly and never silently:
// the result gets the reason ATTEMPTS_LEGACY_RECOUNT with the old and the new value, the history is kept whole,
// every change is logged, and the assessor is shown a notice until it is dismissed (src/scoring/attempts.js).
const recounted = recountResults(state.results || {}, cellK => {
  const sep = cellK.indexOf(":");
  const ath = state.athletes.find(x => String(x.id) === cellK.slice(0, sep));
  if (!ath) return null;
  try {
    return permittedAttempts(rules(ath), cellK.slice(sep + 1)).count;
  } catch (e) {
    logEvent("warn", "ATTEMPTS_UNKNOWN_TEST", { key: cellK, message: errText(e) });
    return null;
  }
});

state.results = recounted.results;

// once per change: a recounted cell has was = now at the next start and is not logged again
for (const c of recounted.changes) if (c.changed) logEvent("warn", "ATTEMPTS_RECOUNTED", c);

export const recountChanged = recounted.changes.filter(c => c.changed).length;

if (!state.theme) state.theme = "auto";

if (state.assessor === undefined) state.assessor = "";

if (state.centre === undefined) state.centre = "";

if (!state.deviceId)
  state.deviceId = crypto.randomUUID
    ? crypto.randomUUID()
    : "dev-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

if (!state.sync) state.sync = { url: "", key: "", media: false, last: null, uids: {} };

// The sync queue and what the server already has (src/sync/runner.js). Added after the first release, so a state
// saved before has none of it.
if (!Array.isArray(state.sync.queue)) state.sync.queue = [];

if (!state.sync.sent || typeof state.sync.sent !== "object") state.sync.sent = {};

if (!state.sync.uids || typeof state.sync.uids !== "object") state.sync.uids = {};

// fingerprints of athletes the server refused (src/sync/refusals.js)
if (!state.sync.refused || typeof state.sync.refused !== "object") state.sync.refused = {};

// OFF by default for the field days (owner decision 11 Dec): the data leaves a phone by CSV export; sync is
// switched on by the assessor, after the sync checks pass
if (state.sync.auto === undefined) state.sync.auto = false;

if (state.sync.deleteAfter === undefined) state.sync.deleteAfter = false;

if (typeof state.sync.keyFor !== "string") state.sync.keyFor = "";

if (state.sprintLines) {
  state.trackLines = { ...(state.trackLines || {}), sprint_30m: state.sprintLines };
  delete state.sprintLines;
}

if (
  ![
    "home",
    "login",
    "register",
    "consent",
    "setup",
    "session",
    "cell",
    "manual",
    "saved",
    "reports",
    "report",
    "roster",
    "about",
    "settings",
    "athletes",
  ].includes(state.route)
)
  state.route = "home";

if (state.session && !state.session.date) state.session.date = todayISO();

state.athletes.forEach(a => {
  if (!a.date) a.date = todayISO();
});
