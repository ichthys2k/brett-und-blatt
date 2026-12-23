import { sanitizeWorksheet, type Worksheet } from '@brett-und-blatt/engine';

/*
 * Antworten beim Lösen eines Arbeitsblatts am Gerät (#2247, Etappe 6). Sie bleiben ausschließlich in diesem Gerätespeicher: kein
 * Pass-Block, kein Abgleich, keine Übertragung eines Passes (`DEVICE_ONLY_KEYS` in `passes.ts`), kein Server, kein Lernstand, keine
 * Statistik und keine Quests. `apps/web/test/worksheetAnswers.test.ts` wacht darüber. Je Pass getrennt über `SCOPED_KEYS`.
 * Dazu eine Kopie der zuletzt empfangenen Blätter, damit ein Neuladen auch ohne Netz nichts verliert.
 */

export const WORKSHEET_ANSWERS_KEY = 'brett-und-blatt:blatt-antworten';
export const RECEIVED_SHEETS_KEY = 'brett-und-blatt:blatt-empfangen';

const MAX_SHEETS = 20;
const MAX_RECEIVED = 8;
const MAX_FIELDS = 600;
export const ANSWER_MAX_LENGTH = 4000;

export interface SheetAnswers {
  /** Feldschlüssel aus `solveTasks` → Eingabe. */
  answers: Record<string, string>;
  /** Geprüfte Aufgaben (Schlüssel); eine geänderte Antwort nimmt ihren wieder heraus. */
  checked: string[];
  /** Selbstvergleich nach dem Prüfen. */
  self: Record<string, 'yes' | 'no'>;
}

export const emptyAnswers = (): SheetAnswers => ({ answers: {}, checked: [], self: {} });

export const answersRef = (sheetId: string, version: 'A' | 'B'): string => `${sheetId}:${version}`;

type Book = Record<string, unknown>;
type Entry = { at?: number };

function readBook(key: string): Book {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(key) ?? '{}');
    return value && typeof value === 'object' && !Array.isArray(value) ? (value as Book) : {};
  } catch {
    return {};
  }
}

/** Schreibt einen Eintrag (oder entfernt ihn) und behält nur die zuletzt benutzten. `false`, wenn der Speicher voll oder gesperrt ist. */
function writeEntry(key: string, ref: string, entry: object | null, max: number): boolean {
  const book = readBook(key);
  delete book[ref];
  const others = Object.entries(book)
    .sort(([, a], [, b]) => ((b as Entry)?.at ?? 0) - ((a as Entry)?.at ?? 0))
    .slice(0, max - (entry ? 1 : 0));
  const next = Object.fromEntries(entry ? [[ref, entry], ...others] : others);
  try {
    if (Object.keys(next).length) window.localStorage.setItem(key, JSON.stringify(next));
    else window.localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

const strings = (value: unknown, valid: (v: unknown) => boolean): [string, string][] =>
  value && typeof value === 'object' ? (Object.entries(value as Record<string, unknown>).filter(([k, v]) => k !== '__proto__' && typeof v === 'string' && valid(v)).slice(0, MAX_FIELDS) as [string, string][]) : [];

export function loadSheetAnswers(ref: string): SheetAnswers {
  const raw = readBook(WORKSHEET_ANSWERS_KEY)[ref] as Partial<SheetAnswers> | undefined;
  if (!raw || typeof raw !== 'object') return emptyAnswers();
  return {
    answers: Object.fromEntries(strings(raw.answers, () => true).map(([k, v]) => [k, v.slice(0, ANSWER_MAX_LENGTH)])),
    checked: Array.isArray(raw.checked) ? raw.checked.filter((k): k is string => typeof k === 'string').slice(0, MAX_FIELDS) : [],
    self: Object.fromEntries(strings(raw.self, (v) => v === 'yes' || v === 'no')) as SheetAnswers['self'],
  };
}

export function saveSheetAnswers(ref: string, value: SheetAnswers, now: number = Date.now()): boolean {
  const empty = !Object.values(value.answers).some(Boolean) && !value.checked.length && !Object.keys(value.self).length;
  return writeEntry(WORKSHEET_ANSWERS_KEY, ref, empty ? null : { ...value, at: now }, MAX_SHEETS);
}

export const clearSheetAnswers = (ref: string): boolean => writeEntry(WORKSHEET_ANSWERS_KEY, ref, null, MAX_SHEETS);

export function loadReceivedSheet(id: string): Worksheet | null {
  const raw = readBook(RECEIVED_SHEETS_KEY)[id] as { sheet?: unknown } | undefined;
  return raw ? sanitizeWorksheet(raw.sheet) : null;
}

export const saveReceivedSheet = (id: string, sheet: Worksheet, now: number = Date.now()): boolean => writeEntry(RECEIVED_SHEETS_KEY, id, { sheet, at: now }, MAX_RECEIVED);
