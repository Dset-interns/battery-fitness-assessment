// tools/backend/py.mjs: the backend's Python is found the same way on macOS, Linux and Windows, so `npm run verify`
// can run on all three.
import { describe, it, expect } from "vitest";
import cp from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { venvPythonPath, backendPython, systemPythonCandidates, firstWorkingPython } from "../../tools/backend/py.mjs";

const ROOT = path.resolve(import.meta.dirname, "../..");
const CLI = path.join(ROOT, "tools/backend/py.mjs");

describe("where a virtual environment keeps its interpreter", () => {
  it("bin/python on macOS and Linux", () => {
    for (const platform of ["darwin", "linux"])
      expect(venvPythonPath("/repo/backend/.venv", platform), platform).toBe("/repo/backend/.venv/bin/python");
  });
  it("Scripts\\python.exe on Windows", () => {
    expect(venvPythonPath("C:\\repo\\backend\\.venv", "win32")).toBe("C:\\repo\\backend\\.venv\\Scripts\\python.exe");
  });
  it("the backend's interpreter is the one of backend/.venv, and null when the environment has not been made", () => {
    /** @type {string[]} */ const asked = [];
    const there = (/** @type {string} */ p) => {
      asked.push(p);
      return true;
    };
    expect(backendPython("/repo", "linux", there)).toBe("/repo/backend/.venv/bin/python");
    expect(asked).toEqual(["/repo/backend/.venv/bin/python"]);
    expect(backendPython("/repo", "linux", () => false)).toBeNull();
    expect(backendPython("/repo", "darwin", p => p.endsWith("Scripts\\python.exe"))).toBeNull(); // a Windows layout is not looked for on a Mac
  });
});

describe("the system Python that makes the environment", () => {
  it("python3 first on macOS and Linux; the py launcher first on Windows, where `python` may be the Store stub", () => {
    expect(systemPythonCandidates("linux").map(c => c.cmd)).toEqual(["python3", "python"]);
    expect(systemPythonCandidates("darwin").map(c => c.cmd)).toEqual(["python3", "python"]);
    expect(systemPythonCandidates("win32")).toEqual([
      { cmd: "py", args: ["-3"] },
      { cmd: "python", args: [] },
      { cmd: "python3", args: [] },
    ]);
  });
  it("the first candidate that runs and reports a Python 3 is taken, and it is asked with its own arguments", () => {
    /** @type {string[]} */ const calls = [];
    /** @param {Record<string, {status: number|null, stdout?: string, stderr?: string}>} answers */
    const runner = answers => (/** @type {string} */ cmd, /** @type {string[]} */ args) => {
      calls.push([cmd, ...args].join(" "));
      return answers[cmd] || { status: null };
    };
    const win = systemPythonCandidates("win32");
    expect(firstWorkingPython(win, runner({ py: { status: 0, stdout: "Python 3.12.4\n" } }))).toEqual({
      cmd: "py",
      args: ["-3"],
    });
    expect(calls).toEqual(["py -3 --version"]);
    expect(firstWorkingPython(win, runner({ python: { status: 0, stdout: "Python 3.11.9" } }))).toEqual({
      cmd: "python",
      args: [],
    }); // py is not installed: status null
  });
  it("a command that is missing, fails, prints nothing or is Python 2 is passed over; none working gives null", () => {
    const c = systemPythonCandidates("linux");
    expect(
      firstWorkingPython(c, cmd =>
        cmd === "python3" ? { status: 9009, stdout: "" } : { status: 0, stdout: "Python 3.13.1" },
      ),
    ).toEqual({ cmd: "python", args: [] });
    expect(
      firstWorkingPython(c, cmd =>
        cmd === "python3" ? { status: 0, stdout: "" } : { status: 0, stdout: "Python 3.13.1" },
      ),
    ).toEqual({ cmd: "python", args: [] }); // the Store stub exits 0 and prints nothing
    expect(
      firstWorkingPython(c, cmd =>
        cmd === "python3" ? { status: 0, stderr: "Python 2.7.18" } : { status: 0, stderr: "Python 3.9.0" },
      ),
    ).toEqual({ cmd: "python", args: [] }); // old Pythons print the version on stderr
    expect(firstWorkingPython(c, () => ({ status: null }))).toBeNull();
    expect(firstWorkingPython([], () => ({ status: 0, stdout: "Python 3.12.0" }))).toBeNull();
  });
});

describe("the command line", () => {
  /** @param {string[]} args */
  const run = args => cp.spawnSync(process.execPath, [CLI, ...args], { encoding: "utf8" });
  it("with no argument prints the usage and exits 2: it never runs Python with nothing to do", () => {
    const r = run([]);
    expect(r.status).toBe(2);
    expect(r.stderr).toMatch(/usage: node tools\/backend\/py\.mjs/);
  });
  it.skipIf(!backendPython(ROOT))(
    "passes its arguments to the environment's Python, runs it in backend/, and gives back its exit status",
    () => {
      const ok = run([
        "-c",
        "import os, sys; print(os.path.basename(os.getcwd())); print(sys.prefix == sys.base_prefix); sys.exit(0)",
      ]);
      expect(ok.status).toBe(0);
      expect(ok.stdout.split(/\r?\n/).filter(Boolean)).toEqual(["backend", "False"]); // in backend/, and inside a virtual environment
      expect(run(["-c", "import sys; sys.exit(7)"]).status).toBe(7);
    },
  );
  it("the npm scripts for the backend all go through it: none spells out a path that exists on one system only", () => {
    const scripts = /** @type {Record<string, string>} */ (
      JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")).scripts
    );
    const backend = Object.entries(scripts).filter(([name]) => name.startsWith("backend:"));
    expect(backend.map(([name]) => name).sort()).toEqual([
      "backend:contract",
      "backend:ready",
      "backend:setup",
      "backend:test",
      "backend:types",
    ]);
    for (const [name, cmd] of backend) {
      expect(cmd, name).toMatch(/^node tools\/backend\/py\.mjs /);
      expect(cmd, name).not.toMatch(/\.venv|python3|\bcd \b|test -x/);
    }
  });
});
