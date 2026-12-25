/** Höchstens so oft stößt die Rückkehr zur Seite einen Abgleich an. */
export const RETURN_SYNC_MIN_GAP_MS = 10_000;

/**
 * Meldet, wenn jemand zur Seite zurückkehrt (Reiter oder Fenster wieder vorn). Ein Gerät, das lange offen lag, kennt
 * sonst die Einkäufe der anderen nicht und gibt denselben Vorrat ein zweites Mal aus.
 */
export function watchReturn(onReturn: () => void, doc: Document = document, win: Window = window, now: () => number = Date.now): () => void {
  let last = -Infinity;
  const run = () => {
    if (doc.visibilityState !== 'visible' || now() - last < RETURN_SYNC_MIN_GAP_MS) return;
    last = now();
    onReturn();
  };
  run();
  doc.addEventListener('visibilitychange', run);
  win.addEventListener('focus', run);
  return () => {
    doc.removeEventListener('visibilitychange', run);
    win.removeEventListener('focus', run);
  };
}
