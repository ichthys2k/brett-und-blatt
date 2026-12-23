import { recordSheet, sanitizeSheetBook, type SheetBest, type SheetBook, type SheetRecord } from '@brett-und-blatt/engine';
import { reportStorageFull } from './storageFull';

/*
 * Eigene Bestwerte je Spiel und Einstellung (#2369), nur auf diesem Gerät: `brett-und-blatt:blattwerte` (je Pass, `SCOPED_KEYS`),
 * ohne Pass-Abgleich und ohne Server.
 */
const KEY = 'brett-und-blatt:blattwerte';

export function loadSheetBook(): SheetBook {
  try {
    return sanitizeSheetBook(JSON.parse(window.localStorage.getItem(KEY) ?? 'null'));
  } catch {
    return {};
  }
}

export function sheetBest(key: string): SheetBest | null {
  return loadSheetBook()[key] ?? null;
}

export function saveSheetScore(key: string, score: number, better: 'higher' | 'lower', date: string | null): SheetRecord {
  const record = recordSheet(loadSheetBook(), key, score, better, date);
  try {
    window.localStorage.setItem(KEY, JSON.stringify(record.book));
  } catch {
    reportStorageFull();
  }
  return record;
}
