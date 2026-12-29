// DEBUG BUILDS ONLY. The videos and numbers of the finished joint and reach trials are still on the test phone: one button to delete them. This file goes when they are gone.
/** @param {HTMLElement} card @param {{t: (en: string, hi: string) => string, store: {del: (k: string) => Promise<any>, keys: (prefix: string) => Promise<any[]>}, log: (level: string, code: string, detail: object) => void}} d */
export function addClearTrials(card, d) {
  if (card.querySelector("#btnClearTrials")) return;
  void d.store.keys("jointcheck:").then(keys => {
    if (!keys.length || card.querySelector("#btnClearTrials")) return;
    const b = document.createElement("button"); b.id = "btnClearTrials"; b.className = "k-btn k-link"; b.textContent = d.t(`Delete ${keys.length} trial recordings`, `${keys.length} जाँच रिकॉर्डिंग हटाएँ`); card.appendChild(b);
    b.onclick = async () => { b.disabled = true; try { for (const k of keys) await d.store.del(k); ["bfa.jointCheck", "bfa.reachTrial"].forEach(k => localStorage.removeItem(k)); b.textContent = d.t("Deleted", "हटाया गया"); } catch (e) { d.log("warn", "TRIALS_NOT_DELETED", { message: String(e) }); b.disabled = false; b.textContent = d.t("Could not delete them", "हटाया नहीं जा सका"); } };
  }, e => d.log("warn", "TRIALS_NOT_LISTED", { message: String(e) }));
}
