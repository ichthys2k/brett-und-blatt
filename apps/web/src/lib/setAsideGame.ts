/*
 * Ausweg, wenn die gespeicherte lokale Partie beim Anzeigen abstürzt: Sie wird nicht gelöscht, sondern unter einem
 * eigenen Schlüssel beiseitegelegt – nur auf ausdrücklichen Knopfdruck.
 */
const ACTIVE_KEY = 'brett-und-blatt:laufende-partie';
export const SET_ASIDE_KEY = `${ACTIVE_KEY}:beiseite`;

/** Gibt es eine gespeicherte Partie? */
export function hasSavedGame(): boolean {
  try {
    return window.localStorage.getItem(ACTIVE_KEY) !== null;
  } catch {
    return false;
  }
}

/** Legt die gespeicherte Partie beiseite. `false`, wenn das nicht ging; dann bleibt sie, wo sie war. */
export function setAsideSavedGame(): boolean {
  try {
    const raw = window.localStorage.getItem(ACTIVE_KEY);
    if (raw === null) return false;
    // Erst den alten Platz freimachen: Auch bei vollem Speicher passt der Text dann an den neuen.
    window.localStorage.removeItem(ACTIVE_KEY);
    try {
      window.localStorage.setItem(SET_ASIDE_KEY, raw);
      return true;
    } catch {
      window.localStorage.setItem(ACTIVE_KEY, raw);
      return false;
    }
  } catch {
    return false;
  }
}
