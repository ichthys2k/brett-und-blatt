import { parseStoredRun, runStorageKey, type RunConfig, type StoredRun } from '@brett-und-blatt/physik3d/run';
import { courseCheckpointOrder, type GipfelCourseId, type GipfelCourseSpec } from './courses';
import { ghostStorageKey } from './ghost';

/*
 * Speedrun in Gipfelhüpfer (Bewegungskern M6): Strecken-Kennung, Zeitnahme-Einstellungen und lokale Bestzeit. Die Rechnung steht
 * in `@brett-und-blatt/physik3d/run` (fester 60-Hz-Schritt). Die Bestzeit bleibt auf dem Gerät (`brett-und-blatt:lauf:<strecke>`).
 * Die frühere Geister-Aufzeichnung (`ghost.ts`, nur Stützstellen in Millisekunden, keine Eingaben) kann nicht in eine Eingabe-
 * aufzeichnung übersetzt werden und wird deshalb beim ersten Laden eines Kurses verworfen (`discardLegacyGhost`).
 */

/** Kennung der Strecke je Kurs (Bewegungsprofil `precise`); höchstens 40 Zeichen. */
export const gipfelLevelId = (courseId: GipfelCourseId): string => `gipfel-${courseId}-precise`;

/** Zeitnahme-Einstellungen eines Kurses: Fahnen in Streckenreihenfolge, Abkürzungen dürfen höchstens `checkpointMaxSkip` auslassen. */
export function gipfelRunConfig(course: GipfelCourseSpec): RunConfig {
  return { checkpoints: courseCheckpointOrder(course), startRadius: 0.5, maxSkip: course.checkpointMaxSkip ?? 0 };
}

export function loadBestRun(level: string): StoredRun | null {
  try {
    return parseStoredRun(typeof localStorage === 'undefined' ? null : localStorage.getItem(runStorageKey(level)));
  } catch {
    return null;
  }
}

export function saveBestRun(level: string, run: StoredRun): void {
  try {
    localStorage.setItem(runStorageKey(level), JSON.stringify(run));
  } catch {
    // Speicher voll oder gesperrt: die Bestzeit gilt dann nur für diese Sitzung.
  }
}

/** Entfernt eine gespeicherte Geister-Aufzeichnung des alten Formats (siehe Kopf); gibt zurück, ob eine da war. */
export function discardLegacyGhost(courseId: GipfelCourseId): boolean {
  try {
    const key = ghostStorageKey(courseId);
    if (localStorage.getItem(key) === null) return false;
    localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
