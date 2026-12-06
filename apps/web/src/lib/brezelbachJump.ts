import { navigate, paths } from './router';

/*
 * Sprung zu einem Abschnitt der Brezelstube von außen (#1430), z. B. von der Ausrufer-Karte auf dem Startbildschirm:
 * Der Wunsch liegt kurz in `sessionStorage`, die Seite liest ihn beim Öffnen einmal und springt dorthin.
 */

const JUMP_KEY = 'bub.brezelbach.jump';

/** Öffnet die Brezelstube und springt zum Abschnitt `focus` (Schlüssel aus `FEATURE_INFO`, z. B. `herald`). */
export function openBrezelbachAt(focus: string): void {
  try {
    window.sessionStorage.setItem(JUMP_KEY, focus);
  } catch {
    // Ohne Speicher öffnet sich die Seite einfach oben.
  }
  navigate(paths.brezelbach);
}

/** Liest den Sprungwunsch einmal und löscht ihn. */
export function takeBrezelbachJump(): string | null {
  try {
    const focus = window.sessionStorage.getItem(JUMP_KEY);
    if (focus !== null) window.sessionStorage.removeItem(JUMP_KEY);
    return focus;
  } catch {
    return null;
  }
}
