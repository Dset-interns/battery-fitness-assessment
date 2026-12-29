// The app's own code as text, for the tests that check how the parts are wired together.
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "../..");
const WEB = path.join(ROOT, "web");

/**
 * The app does not change while the tests run: what was read or built once is kept. @template T
 * @param {() => T} make
 */
export const once = make => {
  /** @type {{value: T}|null} */
  let kept = null;
  return () => (kept ||= { value: make() }).value;
};

/** @param {string} dir @returns {string[]} */
function filesIn(dir) {
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .flatMap(e => (e.isDirectory() ? filesIn(path.join(dir, e.name)) : [path.join(dir, e.name)]))
    .sort();
}

/** The files that draw the pages and run the camera (the code without type checks). */
export const appFiles = once(() =>
  filesIn(path.join(WEB, "src")).filter(
    f => f.endsWith(".js") && fs.readFileSync(f, "utf8").startsWith("// @ts-nocheck"),
  ),
);

/** @param {string} file from the project folder */
export const read = file => fs.readFileSync(path.join(ROOT, file), "utf8");

/**
 * One line of code per thought, whatever the formatter made of it: spaces and line breaks count as one space, none is
 * left inside brackets, and every comment is a closed one.
 * @param {string} text
 */
export const flat = text =>
  text
    .replace(/(^|[\s;,{}()])\/\/ ?(.*)$/gm, (_, before, words) => `${before}/* ${words.replace(/\*\//g, "")} */`)
    .replace(/\s+/g, " ")
    .replace(/([([]) /g, "$1")
    .replace(/,? ([)\]])/g, "$1")
    .replace(/, \}/g, " }")
    .replace(/ \?\./g, "?.")
    .replace(/([\w)\]}"'`]) \.(?=[a-zA-Z])/g, "$1.");

/** All page and camera code, flat, without the names of the two shared objects (`cap.`, `rig.`). */
export const appCode = once(() =>
  flat(
    appFiles()
      .map(f => fs.readFileSync(f, "utf8"))
      .join("\n"),
  )
    .replace(/\b(cap|rig)\.(?=\w)/g, "")
    .replace(/\((cap)(?:, |(?=\)))/g, "("),
);

/** All styles. */
export const styles = () =>
  filesIn(path.join(WEB, "styles"))
    .map(f => fs.readFileSync(f, "utf8"))
    .join("\n");

/** All styles, one rule per line, without spaces that mean nothing. */
export const packedStyles = once(() =>
  styles()
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\s+/g, " ")
    .replace(/ ?([{};,>]) ?/g, "$1")
    .replace(/: (?=[^{}]*[;}])/g, ":")
    .replace(/;\}/g, "}")
    .replace(/\(([a-z-]+): /g, "($1:")
    .replace(/ !important/g, "!important")
    .replace(/([ ,(:])0(\.\d)/g, "$1$2")
    .replace(/\}/g, "}\n"),
);

/** The names of this list that the page code does not import from anywhere. @param {string[]} names */
export const notImported = names => {
  const seen = new Set();
  for (const f of appFiles()) {
    for (const m of fs.readFileSync(f, "utf8").matchAll(/^import \{([^}]*)\} from/gm)) {
      for (const n of m[1].split(",")) seen.add(n.trim().split(/\s+as\s+/)[0]);
    }
  }
  return names.filter(n => !seen.has(n));
};

/** The page frame, its styles (packed) and its code (flat): what used to be one file. */
export const appText = () => `${read("web/index.html")}\n${packedStyles()}\n${appCode()}`;

/** Every line of the page code, as it stands in the files. */
export const sourceLines = () => appFiles().flatMap(f => fs.readFileSync(f, "utf8").split("\n"));
