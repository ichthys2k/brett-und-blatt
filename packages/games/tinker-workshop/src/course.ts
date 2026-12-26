/**
 * Der Kurs: alle Aufträge nacheinander, in der Reihenfolge von `PUZZLES`. Weiter geht es beim ersten
 * Auftrag, der weder geschafft noch übersprungen ist; danach kommen die übersprungenen dran.
 */
import { PUZZLES, puzzleOf } from './puzzles';

/** Nach so vielen erfolglosen Läufen darf man einen Auftrag überspringen. */
export const SKIP_AFTER = 3;

export const CHAPTERS = ['Erste Bahn', 'Mahlen und Backen', 'Teilen und Kreuzen', 'Nebeneinander', 'Lager und Takt', 'Sortieren'] as const;

export interface CourseRecord {
  done: readonly string[];
  skipped: readonly string[];
  /** Erfolglose Läufe je Auftrag. */
  fails: Readonly<Record<string, number>>;
  /** Nach „Von vorn“ zählen frühere Lösungen nicht mehr mit; gelöscht werden sie nicht. */
  restarted: boolean;
}

export const emptyRecord = (restarted = false): CourseRecord => ({ done: [], skipped: [], fails: {}, restarted });

/** Geschafft in diesem Durchgang. `solved`: alle Aufträge mit gespeicherter Lösung. */
export const doneIn = (record: CourseRecord, solved: ReadonlySet<string>): ReadonlySet<string> =>
  new Set(record.restarted ? record.done : [...solved, ...record.done]);

export const markDone = (record: CourseRecord, id: string): CourseRecord => {
  const { [id]: _, ...fails } = record.fails;
  return { ...record, done: record.done.includes(id) ? record.done : [...record.done, id], skipped: record.skipped.filter((s) => s !== id), fails };
};

export const markFail = (record: CourseRecord, id: string): CourseRecord => ({ ...record, fails: { ...record.fails, [id]: (record.fails[id] ?? 0) + 1 } });

export const markSkipped = (record: CourseRecord, id: string): CourseRecord =>
  record.skipped.includes(id) ? record : { ...record, skipped: [...record.skipped, id] };

export const maySkip = (record: CourseRecord, done: ReadonlySet<string>, id: string): boolean =>
  !done.has(id) && (record.fails[id] ?? 0) >= SKIP_AFTER;

/** Übersprungene, die noch offen sind, in Kursreihenfolge. */
export const skippedOpen = (record: CourseRecord, done: ReadonlySet<string>): string[] =>
  PUZZLES.filter((p) => record.skipped.includes(p.id) && !done.has(p.id)).map((p) => p.id);

/** Der nächste Schritt; `current` ist der Auftrag, von dem man gerade kommt. null: alles geschafft. */
export function nextStep(record: CourseRecord, done: ReadonlySet<string>, current?: string): string | null {
  const fresh = PUZZLES.find((p) => p.id !== current && !done.has(p.id) && !record.skipped.includes(p.id));
  if (fresh) return fresh.id;
  const skipped = skippedOpen(record, done);
  // Unter den übersprungenen reihum, damit man nicht immer beim selben landet.
  const at = PUZZLES.findIndex((p) => p.id === current);
  return skipped.find((id) => PUZZLES.findIndex((p) => p.id === id) > at) ?? skipped.find((id) => id !== current) ?? null;
}

export const stepNumber = (id: string): number => PUZZLES.indexOf(puzzleOf(id)) + 1;
export const stepText = (id: string): string => `Auftrag ${stepNumber(id)} von ${PUZZLES.length}`;
