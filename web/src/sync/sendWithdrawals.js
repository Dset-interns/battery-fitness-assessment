// Sync, step 1: asks the server to erase the athletes who were removed.
import { reviveWithdrawals } from "./queue.js";
import { answer, isAuth, post } from "./run.js";

/**
 * Never parked: a withdrawal that an earlier version parked as failed is tried again.
 * @param {import("./run.js").Run} run @returns {Promise<import("./run.js").Ended>}
 */
export async function sendWithdrawals(run) {
  const { d, res } = run;
  run.keep(reviveWithdrawals);
  for (let it = run.due("withdrawal"); it && !d.shouldStop(); it = run.due("withdrawal")) {
    const path = `/v1/athletes/${encodeURIComponent(String(it.key))}/withdraw`;
    const r = await post(run, path, { device_id: d.deviceId });
    const done = r.ok || r.status === 404; // erased now, or already gone: both are what was asked for
    run.record(it.id, { ...answer(r), ok: done });
    if (done) {
      res.withdrawn++;
      run.drop(it.id);
      d.log({ code: "SYNC_WITHDRAWN", athleteId: it.athleteId });
    } else if (isAuth(r.status)) return run.refused("withdrawal");
  }
  return null;
}
