/*
 * Merkzettel für „Pass überall löschen“ (#2574): welche Schritte noch offen sind. Liegt beim Pass (in `SCOPED_KEYS`, nur auf
 * diesem Gerät). Solange er da ist, lädt die App nichts mehr in die Sicherung hoch. Eigenes kleines Modul, damit
 * `playerPass.ts` es ohne Importkreis fragen kann.
 */

export const PASS_DELETE_KEY = 'brett-und-blatt:pass-loeschen';

export type StepStatus = 'ok' | 'fehler' | 'offen';

export interface StepResult {
  id: string;
  label: string;
  status: StepStatus;
  message?: string;
}

export interface DeletionState {
  startedAt: number;
  results: StepResult[];
}

export function loadDeletion(): DeletionState | null {
  try {
    const value = JSON.parse(window.localStorage.getItem(PASS_DELETE_KEY) ?? 'null') as Partial<DeletionState> | null;
    if (!value || typeof value.startedAt !== 'number') return null;
    return { startedAt: value.startedAt, results: Array.isArray(value.results) ? value.results.filter((r) => typeof r?.id === 'string' && typeof r.label === 'string') : [] };
  } catch {
    return null;
  }
}

export function saveDeletion(state: DeletionState | null): void {
  try {
    if (state) window.localStorage.setItem(PASS_DELETE_KEY, JSON.stringify(state));
    else window.localStorage.removeItem(PASS_DELETE_KEY);
  } catch {
    // Ohne Speicher gilt der Merkzettel nur bis zum Neuladen.
  }
}

/** Läuft für den aktiven Pass gerade eine Löschung (auch eine unterbrochene)? */
export const deletionPending = (): boolean => loadDeletion() !== null;
