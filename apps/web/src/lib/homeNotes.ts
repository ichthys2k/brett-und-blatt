import { useSyncExternalStore } from 'react';
import { mergeNotes, sanitizeNotes, type HomeNote } from './mailboxCore';
import { passSyncSoon } from './playerPass';

/*
 * Lob von zu Hause (#1578): Eltern schicken aus dem Familienrat ein Lob (kurzer Text und/oder Stempel) über den
 * Backzeit-Briefkasten. Die App holt es ab, zeigt es mit dem Passtier als Boten und hebt es dauerhaft im Pass auf
 * (`brett-und-blatt:lob`, in `SCOPED_KEYS` und als Pass-Block `lob`, reist also verschlüsselt mit dem Pass auf alle Geräte).
 * Erst wenn es hier gespeichert ist, quittiert die App beim Server – dann löscht der Server es.
 */

export const HOME_NOTES_KEY = 'brett-und-blatt:lob';

const listeners = new Set<() => void>();
let cache: { raw: string | null; list: HomeNote[] } | null = null;

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(HOME_NOTES_KEY);
  } catch {
    return null;
  }
}

export function loadHomeNotes(): HomeNote[] {
  const raw = readRaw();
  if (cache && cache.raw === raw) return cache.list;
  let list: HomeNote[] = [];
  try {
    list = sanitizeHomeNoteList(raw ? JSON.parse(raw) : []);
  } catch {
    list = [];
  }
  cache = { raw, list };
  return list;
}

export function saveHomeNotes(list: readonly HomeNote[], sync = true): void {
  try {
    window.localStorage.setItem(HOME_NOTES_KEY, JSON.stringify(list));
  } catch {
    // Speicher gesperrt: dann bleibt das Lob beim Server und kommt beim nächsten Mal wieder.
  }
  cache = null;
  for (const listener of listeners) listener();
  if (sync) passSyncSoon();
}

/** Legt neue Lobe ab; gibt die wirklich neuen zurück und ob sie gespeichert sind. */
export function keepHomeNotes(incoming: readonly HomeNote[]): { fresh: HomeNote[]; saved: boolean } {
  if (!incoming.length) return { fresh: [], saved: true };
  const { list, fresh } = mergeNotes(loadHomeNotes(), incoming);
  if (fresh.length) saveHomeNotes(list);
  const known = new Set(loadHomeNotes().map((n) => n.id));
  return { fresh, saved: incoming.every((n) => known.has(n.id)) };
}

/** Für den Pass-Block: beide Listen vereinen. */
export const mergeHomeNoteLists = (remote: HomeNote[], local: HomeNote[]): HomeNote[] => mergeNotes(local, remote).list;
export const sameHomeNoteLists = (a: HomeNote[], b: HomeNote[]): boolean => a.length === b.length && a.every((n, i) => n.id === b[i]?.id);
export const sanitizeHomeNoteList = (value: unknown): HomeNote[] => (Array.isArray(value) ? mergeNotes([], value.flatMap((e) => sanitizeNotes([e]))).list : []);

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === HOME_NOTES_KEY) listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

export function useHomeNotes(): HomeNote[] {
  return useSyncExternalStore(subscribe, loadHomeNotes, () => []);
}
