import { reportStorageFull } from './storageFull';
import { parseStored } from './damagedBackup';
import { addTraps, applyGameResults, compactLearnBook, emptyLearnBook, learnBookToStored, sanitizeLearnBook, type AnkiCollection, type GameResult, type LearnBook, type TrapTally } from '@brett-und-blatt/engine';
import { loadCollection } from './library';
import { passSyncSoon } from './playerPass';

/*
 * Lernstand der eigenen Sammlung (#101, L5): ein Lernbuch im Speicher des Geräts und im Pass-Block `lernen`. Importierte Anki-Pakete
 * führen ihren Lernstand selbst (IndexedDB, siehe `ankiStore.ts`).
 */

import { LEARN_KEY } from '@brett-und-blatt/ui';

export { LEARN_KEY };

/** Mitternacht dieses Tages nach der Uhr des Geräts (Sekunden): der Tag 0 für neue Lernbücher. */
export function localMidnight(now = Date.now()): number {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  return Math.floor(d.getTime() / 1000);
}

/** Stand, den der Gerätespeicher nicht aufnehmen konnte: gilt bis zum nächsten erfolgreichen Speichern oder Neuladen (WEB-K-4). */
let unsaved: LearnBook | null = null;

export function loadLearnBook(): LearnBook {
  if (unsaved) return unsaved;
  try {
    const book = sanitizeLearnBook(parseStored(LEARN_KEY, window.localStorage.getItem(LEARN_KEY)));
    return book.crt > 0 ? book : { ...book, crt: localMidnight() };
  } catch {
    return emptyLearnBook(localMidnight());
  }
}

export function saveLearnBook(book: LearnBook, col?: AnkiCollection): void {
  try {
    window.localStorage.setItem(LEARN_KEY, JSON.stringify(learnBookToStored(compactLearnBook(book, Date.now(), col))));
    unsaved = null;
  } catch {
    // Speicher voll oder gesperrt: der Stand bleibt im Arbeitsspeicher, bis die Seite neu lädt, und es wird gemeldet.
    unsaved = book;
    reportStorageFull();
  }
  passSyncSoon();
}

/** Typische Fehler aus Lernspielen (#1128), nur auf diesem Gerät. */
export const TRAPS_KEY = 'brett-und-blatt:fehler';

export function loadTraps(): TrapTally {
  try {
    return addTraps(JSON.parse(window.localStorage.getItem(TRAPS_KEY) ?? 'null'), []);
  } catch {
    return {};
  }
}

/** Trägt das Ergebnis einer Partie als Wiederholungen ein (Lernen beim Spielen, #223). Liefert, wie viele Karten gezählt wurden. */
export function recordGameLearning(results: readonly GameResult[], now = Date.now()): number {
  if (results.length === 0) return 0;
  if (results.some((r) => r.trap)) {
    try {
      window.localStorage.setItem(TRAPS_KEY, JSON.stringify(addTraps(loadTraps(), results)));
    } catch {
      // ohne Speicher keine Fehlerzählung
    }
  }
  const col = loadCollection();
  const { book, applied } = applyGameResults(col, loadLearnBook(), results, now);
  if (applied > 0) saveLearnBook(book, col);
  return applied;
}
