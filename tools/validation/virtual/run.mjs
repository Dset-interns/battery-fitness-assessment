// @ts-nocheck: a simulator script, run by hand (node tools/validation/virtual/run.mjs)
// node tools/validation/virtual/run.mjs [t1_height ...]   runs the virtual tests and writes results.json
import fs from "node:fs";
import path from "node:path";
import { rows, print } from "./world.mjs";
const here = import.meta.dirname,
  want = process.argv.slice(2),
  files = fs
    .readdirSync(here)
    .filter(f => /^t\d+_/.test(f))
    .sort((a, b) => parseInt(a.slice(1)) - parseInt(b.slice(1)))
    .filter(f => !want.length || want.includes(f.replace(".mjs", "")));
for (const f of files) {
  const n = rows.length,
    t = Date.now();
  await import(`./${f}`);
  console.log(`\n== ${f} ${((Date.now() - t) / 1000).toFixed(1)} s`);
  for (const k of new Set(rows.slice(n).map(r => r.key))) print(k);
}
if (process.env.OUT) fs.writeFileSync(path.resolve(process.env.OUT), JSON.stringify(rows, null, 1));
