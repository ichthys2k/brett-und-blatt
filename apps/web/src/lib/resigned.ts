/*
 * Wer hat in welcher Partie aufgegeben (#2378)? Am Ergebnis allein ist das nicht zu sehen: In Spielen mit `resignMove`
 * scheidet der Platz nur aus und die Partie läuft weiter. Deshalb merkt sich das Gerät das Aufgeben, auch über ein
 * Neuladen hinweg.
 */

export const RESIGNED_KEY = 'brett-und-blatt:aufgegeben';
/** So viele Partien bleiben gemerkt. */
export const RESIGNED_KEPT = 50;

type Entry = [sessionId: string, seat: number];

/** Rückfall, falls der Speicher nicht geht. */
let memory: Entry[] = [];

function load(): Entry[] {
  try {
    const raw = JSON.parse(localStorage.getItem(RESIGNED_KEY) ?? 'null') as unknown;
    if (Array.isArray(raw)) return raw.filter((e): e is Entry => Array.isArray(e) && typeof e[0] === 'string' && typeof e[1] === 'number');
  } catch {
    // kein oder kaputter Speicher
  }
  return memory;
}

export function markResigned(sessionId: string, seat: number): void {
  memory = [...load(), [sessionId, seat] as Entry].slice(-RESIGNED_KEPT);
  try {
    localStorage.setItem(RESIGNED_KEY, JSON.stringify(memory));
  } catch {
    // dann gilt die Merkliste nur bis zum Neuladen
  }
}

export function resignedSeats(sessionId: string): number[] {
  return load()
    .filter(([id]) => id === sessionId)
    .map(([, seat]) => seat);
}
