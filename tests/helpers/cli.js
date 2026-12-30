// Starts a helper program of tools/ as a person would, without waiting for one before the next is started.
import { execFile } from "node:child_process";

/**
 * @param {string} file @param {string[]} [args]
 * @returns {Promise<{status: number|null, stdout: string, stderr: string}>} status: its exit code, null when it was
 *   stopped from outside
 */
export const runTool = (file, args = []) =>
  new Promise(done => {
    const child = execFile(process.execPath, [file, ...args], { encoding: "utf8", maxBuffer: 1 << 26 }, (_, out, err) =>
      done({ status: child.exitCode, stdout: out, stderr: err }),
    );
  });
