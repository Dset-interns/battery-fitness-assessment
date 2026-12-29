// Runs the backend's own Python (the virtual environment in backend/.venv) the same way on macOS, Linux and Windows.
//
// A virtual environment keeps its interpreter in bin/python on macOS and Linux and in Scripts\python.exe on Windows,
// and the
// system interpreter is `python3` on the first two and usually `python` (or the `py` launcher) on Windows. The npm
// scripts used
// to spell out the macOS and Linux forms, so `npm run verify` could not finish on Windows. They now go through this
// file.
//
//   node tools/backend/py.mjs --setup            make backend/.venv and install backend/requirements-dev.lock (exact
// versions) into it
//   node tools/backend/py.mjs --ready            the same, only when backend/.venv has no interpreter yet
//   node tools/backend/py.mjs <arguments...>     run the environment's Python with these arguments, in backend/
//
// The exit status is the status of the program that was run. Nothing is printed on success except what that program
// prints.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { pathToFileURL } from "node:url";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "../..");
const BACKEND = path.join(ROOT, "backend");

/**
 * Where a virtual environment keeps its interpreter.
 * @param {string} venvDir @param {string} [platform] process.platform; "win32" is Windows
 * @returns {string}
 */
export function venvPythonPath(venvDir, platform = process.platform) {
  return platform === "win32"
    ? path.win32.join(venvDir, "Scripts", "python.exe")
    : path.posix.join(venvDir, "bin", "python");
}

/**
 * The interpreter of backend/.venv, or null when the environment has not been made.
 * @param {string} [root] the repository @param {string} [platform] @param {(p: string) => boolean} [exists]
 * @returns {string|null}
 */
export function backendPython(root = ROOT, platform = process.platform, exists = fs.existsSync) {
  const p = venvPythonPath((platform === "win32" ? path.win32 : path.posix).join(root, "backend", ".venv"), platform); // the separators of that system, whichever system this runs on
  return exists(p) ? p : null;
}

/**
 * The commands to try, in order, for a system Python that can make the environment.
 * @param {string} [platform]
 * @returns {Array<{cmd: string, args: string[]}>}
 */
export function systemPythonCandidates(platform = process.platform) {
  return platform === "win32"
    ? [
        { cmd: "py", args: ["-3"] },
        { cmd: "python", args: [] },
        { cmd: "python3", args: [] },
      ] // the launcher first: `python` may be the Store stub
    : [
        { cmd: "python3", args: [] },
        { cmd: "python", args: [] },
      ];
}

/**
 * The first candidate that runs and reports a Python 3.
 * @param {Array<{cmd: string, args: string[]}>} candidates
 * @param {(cmd: string, args: string[]) => {status: number|null, stdout?: string, stderr?: string}} run
 * @returns {{cmd: string, args: string[]}|null}
 */
export function firstWorkingPython(candidates, run) {
  for (const c of candidates) {
    const r = run(c.cmd, [...c.args, "--version"]);
    if (r.status === 0 && /Python 3\./.test(`${r.stdout || ""}${r.stderr || ""}`)) return c;
  }
  return null;
}

/** @param {string} cmd @param {string[]} args @param {object} [opt] */
const exec = (cmd, args, opt = {}) => spawnSync(cmd, args, { stdio: "inherit", ...opt });

/**
 * Make backend/.venv and install the exact versions of backend/requirements-dev.lock (the same ones on every
 * machine).
 * @returns {number} exit status
 */
function setup() {
  const sys = firstWorkingPython(systemPythonCandidates(), (cmd, args) => spawnSync(cmd, args, { encoding: "utf8" }));
  if (!sys) {
    process.stderr.write(
      "No Python 3 was found (tried: " +
        systemPythonCandidates()
          .map(c => [c.cmd, ...c.args].join(" "))
          .join(", ") +
        "). Install Python 3.11 or later.\n",
    );
    return 1;
  }
  const made = exec(sys.cmd, [...sys.args, "-m", "venv", path.join(BACKEND, ".venv")]);
  if (made.status !== 0) {
    process.stderr.write("Could not make backend/.venv.\n");
    return made.status ?? 1;
  }
  const py = backendPython();
  if (!py) {
    process.stderr.write("backend/.venv was made but holds no interpreter.\n");
    return 1;
  }
  return exec(py, ["-m", "pip", "install", "-q", "-r", path.join(BACKEND, "requirements-dev.lock")]).status ?? 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  if (args[0] === "--setup") process.exit(setup());
  if (args[0] === "--ready") process.exit(backendPython() ? 0 : setup());
  if (!args.length) {
    process.stderr.write("usage: node tools/backend/py.mjs --setup | --ready | <arguments for the backend's Python>\n");
    process.exit(2);
  }
  const py = backendPython();
  if (!py) {
    process.stderr.write("backend/.venv is not set up: run  npm run backend:setup\n");
    process.exit(1);
  }
  const r = exec(py, args, { cwd: BACKEND });
  if (r.error) {
    process.stderr.write(`Could not start ${py}: ${r.error.message}\n`);
    process.exit(1);
  }
  process.exit(r.status ?? 1);
}
