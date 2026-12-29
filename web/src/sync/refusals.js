// An athlete the server refused (its answer lists the athlete in `rejected`: consent incomplete, signer missing,
// ...) is not sent again by every 30 s run: the same refusal would come back for ever (senior round 2, R2-5). Its
// fingerprint at the moment of the refusal is remembered. An automatic run leaves the athlete alone until the
// athlete changes (an edit, a new consent: the fingerprint differs); "Sync now" (the assessor asks) always tries
// again, so a server-side fix is picked up on request. Pure.

/**
 * @param {Array<{id: string|number, fp: string}>} candidates the athletes whose results differ from what the
 *   server has (id and current fingerprint)
 * @param {Record<string, string>} refused fingerprints remembered at a refusal, by athlete id
 * @param {boolean} manual the assessor pressed "Sync now"
 * @returns {Array<{id: string|number, fp: string}>} the athletes this run sends
 */
export function athletesForRun(candidates, refused, manual) {
  return manual ? candidates : candidates.filter(c => refused[String(c.id)] !== c.fp);
}

/**
 * The refusals to remember after a batch: the ones refused now (for athletes still on the phone), and the ones
 * to forget (athletes the server has accepted now).
 * @param {{refusedFps?: Record<string, string>, fps: Record<string, string>}} sent from the runner
 * @param {(id: string) => boolean} onPhone
 * @returns {{remember: Record<string, string>, forget: string[]}}
 */
export function refusalEffects(sent, onPhone) {
  /** @type {Record<string, string>} */ const remember = {};
  for (const [id, fp] of Object.entries(sent.refusedFps || {})) if (onPhone(id)) remember[id] = fp;
  return { remember, forget: Object.keys(sent.fps || {}) };
}

/**
 * The line shown after a run that the server refused some athletes in. Codes of the server's reasons only; no names.
 * @param {Array<{local_id: string, reason: string}>} rejected @returns {{n: number, reasons: string[]}}
 */
export function refusalSummary(rejected) {
  return {
    n: rejected.length,
    reasons: [...new Set(rejected.map(r => String((r && r.reason) || "").slice(0, 60)).filter(Boolean))].slice(0, 3),
  };
}
