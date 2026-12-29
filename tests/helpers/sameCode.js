// Compares two pieces of code by what they do, not by how they are written: line breaks, comments, `const a, b` against
// two `const`, braces around a single statement and the names of the shared objects make no difference.
import { parse } from "acorn";

/** @typedef {Record<string, any>} Node */
const SKIP = new Set(["start", "end", "loc", "range", "raw"]);

/** @param {any} n @returns {any} */
function plain(n) {
  if (Array.isArray(n)) return n.flatMap(x => (isStatement(x) ? statements(x) : [plain(x)]));
  if (!n || typeof n !== "object") return typeof n === "bigint" ? String(n) : n;
  if (n instanceof RegExp) return String(n);
  if (n.type === "MemberExpression" && !n.computed && ["cap", "rig"].includes(n.object?.name)) return plain(n.property);
  /** @type {Node} */
  const out = {};
  for (const k in n) {
    if (SKIP.has(k)) continue;
    const v = n[k];
    out[k] = ["consequent", "alternate", "body"].includes(k) && isStatement(v) ? statements(v) : plain(v);
  }
  if (n.type === "Property") delete out.shorthand;
  return out;
}

const isStatement = (/** @type {any} */ n) =>
  !!n && typeof n === "object" && (/Statement$/.test(n.type) || n.type === "VariableDeclaration");

/** @param {Node} n @returns {any[]} */
function statements(n) {
  if (n.type === "BlockStatement") return n.body.flatMap(statements);
  if (n.type === "EmptyStatement") return [];
  if (n.type === "VariableDeclaration") return n.declarations.map((/** @type {Node} */ d) => [n.kind, plain(d)]);
  return [plain(n)];
}

/** Every top-level function, class and value of a script. @param {string} code @returns {Record<string, string>} */
export function pieces(code) {
  const tree = /** @type {Node} */ (parse(code, { ecmaVersion: 2022, sourceType: "module" }));
  const out = /** @type {Record<string, string>} */ ({});
  for (const node of tree.body) {
    const d = node.declaration || node;
    if (d.type === "VariableDeclaration") {
      for (const x of d.declarations) if (x.id.name) out[x.id.name] = JSON.stringify(plain(x.init));
    } else if (d.id) out[d.id.name] = JSON.stringify([plain(d.params || []), plain(d.body)]);
  }
  return out;
}
