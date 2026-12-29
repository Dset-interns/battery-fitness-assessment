// Writes web/MAP.md: one line per file, taken from the first comment line of the file itself.
// Run: npm run map. tests/project/structure.test.js fails when a file has no such line or the map is out of date.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const WEB = path.resolve(import.meta.dirname, "../../web");
const MAX = 180; // characters of one summary
const OUT = path.join(WEB, "MAP.md");

/** What each folder is for, in the order of the map. @type {Array<[string, string]>} */
export const FOLDERS = [
  ["src/app", "start, saved state, going from page to page, buttons"],
  ["src/app/actions", "what each button does, by subject"],
  ["src/tests", "the list of the ten tests and their guides"],
  ["src/tests/height", "test 1"],
  ["src/tests/weight", "test 2"],
  ["src/tests/sit-reach", "test 3"],
  ["src/tests/vertical-jump", "test 4"],
  ["src/tests/broad-jump", "test 5"],
  ["src/tests/ball-throw", "test 6"],
  ["src/tests/sprint-30m", "test 7"],
  ["src/tests/shuttle", "test 8"],
  ["src/tests/sit-ups", "test 9"],
  ["src/tests/run-800m", "test 10"],
  ["src/tests/shared", "parts that several tests use"],
  ["src/capture", "the recording screen, the same for every test"],
  ["src/camera", "reading pictures and clips, light, the phone's tilt"],
  ["src/vision", "body points, body outline, floor"],
  ["src/vision/sheet", "finding the A4 sheet"],
  ["src/scoring", "results, attempts, confidence, the reasons of a result"],
  ["src/scoring/texts", "the sentences a result is told in, English and Hindi"],
  ["src/protocol", "SAI rules and limits"],
  ["src/integrity", "signature, location, one continuous take"],
  ["src/storage", "what is kept on the phone"],
  ["src/sync", "sending to the server"],
  ["src/report", "PDF, print, CSV"],
  ["src/ui", "texts of the pages"],
  ["src/ui/screens", "one file per page"],
  ["src/ui/parts", "buttons, sheets, lists"],
  ["src/ui/motion", "everything that moves"],
  ["src/shared", "small helpers"],
  ["styles", "the CSS, in the order index.html loads it"],
];

const START = `# Where to find what

Made by \`npm run map\` from the first line of each file. Do not edit by hand.

| Looking for | Open |
|---|---|
| anything about one fitness test | \`src/tests/<test>/\` |
| what its page says | \`page.js\`, \`setup.js\` there |
| the live steps while the camera is open | \`guide.js\` (the rules of the steps), \`live.js\` (screen and sound) there |
| how the recording is read | \`read.js\` there |
| the maths of the number | \`measure.js\` there |
| the result, green or amber | \`result.js\` there, then \`src/scoring/\` |
| a sentence the user reads after a test | \`src/scoring/texts/\` (all languages of one text side by side) |
| a page of the app | \`src/ui/screens/\` |
| what a button does | \`src/app/actions/\`, by the button's \`data-act\` |
| what happens in every camera frame | \`src/capture/onFrame.js\` |
| what happens after Stop | \`src/capture/scoreAndSave.js\` |
| a limit or a rule of the SAI | \`src/protocol/\` |
| colours, sizes | \`styles/tokens.css\` |
`;

/** The first sentence of a file's opening comment. @param {string} text @returns {string} "" when there is none */
export function summary(text) {
  const body = text.replace(/^\/\/ @ts-nocheck[^\n]*\n/, "").trimStart();
  const m = /^(?:\/\/[^\n]*\n?)+|^\/\*[\s\S]*?\*\//.exec(body);
  if (!m || /^\/\*\*? @(typedef|type)/.test(m[0])) return "";
  const words = m[0]
    .replace(/^\/\*+|\*\/$/g, "")
    .replace(/^\s*(\/\/|\*) ?/gm, "")
    .replace(/\s+/g, " ")
    .trim();
  const first = /^.*?[.?!](?= [A-Z(]|$)/.exec(words);
  const line = (first ? first[0] : words).replace(/\|/g, "/");
  return line.length <= MAX ? line : `${line.slice(0, MAX).replace(/[ ,:;(]+\S*$/, "")} ...`;
}

/** @param {string} dir from web/ @returns {string[]} */
export const filesOf = dir =>
  fs
    .readdirSync(path.join(WEB, dir), { withFileTypes: true })
    .filter(e => e.isFile() && /\.(js|css)$/.test(e.name))
    .map(e => e.name)
    .sort();

export function makeMap() {
  const parts = FOLDERS.map(([dir, what]) => {
    const lines = filesOf(dir).map(f => `- \`${f}\`: ${summary(fs.readFileSync(path.join(WEB, dir, f), "utf8"))}`);
    return `## ${dir}: ${what}\n\n${lines.join("\n")}\n`;
  });
  return `${START}\n${parts.join("\n")}`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  fs.writeFileSync(OUT, makeMap());
  process.stdout.write("wrote web/MAP.md\n");
}
