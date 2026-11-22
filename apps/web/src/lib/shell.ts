/*
 * Darstellung der App (#607, K1). Seit #695 (Vorhaben #664) gibt es nur noch die Konsole: `data-shell="console"`
 * steht immer an <html>, ein früher gespeichertes „Klassisch“ (`brett-und-blatt:oberflaeche`) wird still entfernt,
 * der Startparameter `?modus=…` hat keine Wirkung mehr. `useActiveShell` bleibt, bis Partie und Raum entflochten
 * sind (#698).
 */

export type Shell = 'console';

/** Frühere Speicherorte der Wahl und ihres Hinweises (#639); werden beim Start gelöscht. */
const OLD_KEYS = ['brett-und-blatt:oberflaeche', 'brett-und-blatt:oberflaeche-hinweis'];

/** Die Darstellung, die gilt – immer die Konsole. */
export function activeShell(): Shell {
  return 'console';
}

export const useActiveShell = (): Shell => 'console';

if (typeof window !== 'undefined') {
  document.documentElement.dataset.shell = 'console';
  try {
    for (const key of OLD_KEYS) window.localStorage.removeItem(key);
  } catch {
    // Ohne Speicher gibt es auch nichts zu löschen.
  }
}
