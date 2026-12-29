// @ts-nocheck
// Sit and reach: the live frames scored by measure.js, as a stored result.
import { rejected } from "../../scoring/rejected.js";
import { scoreSitReach } from "./measure.js";

export function reachLiveResult(test, ok, options) {
  const scored = scoreSitReach(ok, options);
  if ("reject" in scored) return rejected(test, scored.reject.code, scored.reject.params);
  const { value, confidence, reasons, method, proof, audit } = scored;
  return { valid: true, value, unit: "cm", confidence, reasons, method, proof, audit };
}
