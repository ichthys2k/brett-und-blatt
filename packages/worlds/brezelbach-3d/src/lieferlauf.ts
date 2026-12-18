import { parseStoredRun, runStorageKey, type RunConfig, type StoredRun } from '@brett-und-blatt/physik3d/run';
import { LIEFERLAUF_CHECKPOINTS, LIEFERLAUF_LEVEL_ID, LIEFERLAUF_START } from './erlebnis';

/*
 * „Brezel-Lieferlauf“ (M6): kleine Zeitnahme über den Erlebnisstreifen. Die Rechnung steht in
 * `packages/physik3d/src/runLight.ts` (fester 60-Hz-Schritt); hier nur Strecke und lokale Bestzeit.
 * Es gibt bewusst keine Bestenliste auf dem Server: die Zeit bleibt auf dem Gerät.
 */

export { LIEFERLAUF_LEVEL_ID, LIEFERLAUF_START };

/** Checkpoints in Reihenfolge; das Ziel zählt erst, wenn alle erreicht sind. */
export const LIEFERLAUF_CONFIG: RunConfig = { checkpoints: LIEFERLAUF_CHECKPOINTS, startRadius: 0.5 };

export function loadBestLieferlauf(): StoredRun | null {
  try {
    return parseStoredRun(typeof localStorage === 'undefined' ? null : localStorage.getItem(runStorageKey(LIEFERLAUF_LEVEL_ID)));
  } catch {
    return null;
  }
}

export function saveBestLieferlauf(run: StoredRun): void {
  try {
    localStorage.setItem(runStorageKey(LIEFERLAUF_LEVEL_ID), JSON.stringify(run));
  } catch {
    // Speicher voll oder gesperrt: die Bestzeit gilt dann nur für diese Sitzung.
  }
}

/** Neue Bestzeit? Fehlender Eintrag oder kürzere Zeit. */
export const isNewBest = (ms: number, best: Pick<StoredRun, 'ms'> | null): boolean => !best || ms < best.ms;
