/*
 * Abfragen im Takt nur bei sichtbarer Seite (Cloudflare-Anfragenlimit, Gratis-Tarif 100 000 Worker-Anfragen pro Tag):
 * Ein im Hintergrund vergessener Tab fragt nicht weiter; wird die Seite wieder sichtbar, wird sofort nachgeholt, wenn die
 * letzte Abfrage länger als ein Takt zurückliegt. Gibt die Abmeldefunktion zurück. Der erste Aufruf von `load` bleibt Sache des Aufrufers.
 */
export function pollWhileVisible(load: () => void, everyMs: number): () => void {
  let last = Date.now();
  const run = () => {
    last = Date.now();
    load();
  };
  const timer = window.setInterval(() => {
    if (document.visibilityState !== 'hidden') run();
  }, everyMs);
  const onVisible = () => {
    if (document.visibilityState === 'visible' && Date.now() - last >= everyMs) run();
  };
  document.addEventListener('visibilitychange', onVisible);
  return () => {
    window.clearInterval(timer);
    document.removeEventListener('visibilitychange', onVisible);
  };
}
