import { applyWorksheetCommand, createWorksheet, deletedWorksheet, fitWorksheets, mergeWorksheets, sanitizeWorksheets, WORKSHEET_LIMITS, type Worksheet } from '@brett-und-blatt/engine';
import { useSyncExternalStore } from 'react';
import { passSyncSoon } from './playerPass';

/*
 * Arbeitsblätter des Passes (#2247): im Gerätespeicher unter `brett-und-blatt:arbeitsblaetter` (in `SCOPED_KEYS`) und als Pass-Block
 * `arbeitsblaetter`, also verschlüsselt auf allen Geräten des Passes. Je Blatt gilt der jüngere Stand, Gelöschtes bleibt als Löschmarke.
 */

export const WORKSHEETS_KEY = 'brett-und-blatt:arbeitsblaetter';
/**
 * So viel JSON nimmt der Pass-Block mit: Der Server nimmt 64 KiB Base64 an (verschlüsselt), das sind knapp 49 000 Bytes Klartext.
 * Passt nicht alles hinein, reisen die zuletzt bearbeiteten Blätter; die übrigen bleiben auf diesem Gerät.
 */
export const WORKSHEETS_SYNC_BYTES = 46_000;

const listeners = new Set<() => void>();
let cache: { raw: string | null; list: Worksheet[] } | null = null;

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(WORKSHEETS_KEY);
  } catch {
    return null;
  }
}

/** Alle Blätter samt Löschmarken, neueste zuerst. */
export function loadWorksheets(): Worksheet[] {
  const raw = readRaw();
  if (cache && cache.raw === raw) return cache.list;
  let list: Worksheet[] = [];
  try {
    list = sanitizeWorksheets(raw ? JSON.parse(raw) : []);
  } catch {
    list = [];
  }
  cache = { raw, list };
  return list;
}

/** `false`, wenn der Speicher voll oder gesperrt ist. */
export function saveWorksheets(list: readonly Worksheet[], sync = true): boolean {
  try {
    window.localStorage.setItem(WORKSHEETS_KEY, JSON.stringify(list));
  } catch {
    return false;
  }
  cache = null;
  for (const listener of listeners) listener();
  if (sync) passSyncSoon();
  return true;
}

export const saveWorksheet = (sheet: Worksheet): boolean => saveWorksheets(mergeWorksheets(loadWorksheets().filter((s) => s.id !== sheet.id), [sheet]));

export const liveWorksheets = (list: readonly Worksheet[]): Worksheet[] => list.filter((s) => s.deletedAt === undefined);

export const randomWorksheetId = (): string => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('');

/** Neues Blatt bzw. Kopie; `null`, wenn die Höchstzahl erreicht oder der Speicher voll ist. */
export function addWorksheet(copyOf?: Worksheet): Worksheet | null {
  if (liveWorksheets(loadWorksheets()).length >= WORKSHEET_LIMITS.sheets) return null;
  const id = randomWorksheetId();
  const sheet = copyOf
    ? applyWorksheetCommand({ ...copyOf, id }, { type: 'setMeta', patch: { title: `${copyOf.title} (Kopie)` } }, Date.now())
    : createWorksheet(id, Date.now());
  return saveWorksheet(sheet) ? sheet : null;
}

export function removeWorksheet(id: string): boolean {
  const sheet = loadWorksheets().find((s) => s.id === id);
  return sheet ? saveWorksheet(deletedWorksheet(sheet, Date.now())) : true;
}

/** Pass-Block: was mitreist, und das Einarbeiten eines Stands – Blätter, die nicht mitreisen, bleiben stehen. */
export const syncedWorksheets = (list: readonly Worksheet[]): Worksheet[] => fitWorksheets(list, WORKSHEETS_SYNC_BYTES);
export const mergeSyncedWorksheets = (remote: unknown, local: unknown): Worksheet[] => syncedWorksheets(mergeWorksheets(sanitizeWorksheets(remote), sanitizeWorksheets(local)));
export const sameWorksheets = (a: readonly Worksheet[], b: readonly Worksheet[]): boolean => a.length === b.length && a.every((s, i) => s.id === b[i]?.id && s.updatedAt === b[i]?.updatedAt);
export const receiveWorksheets = (incoming: readonly Worksheet[]): void => {
  saveWorksheets(mergeWorksheets(loadWorksheets(), incoming), false);
};

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}

export function useWorksheets(): Worksheet[] {
  return useSyncExternalStore(subscribe, loadWorksheets, loadWorksheets);
}
