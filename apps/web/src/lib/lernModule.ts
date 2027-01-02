/*
 * Lernmodule und Lernwege (`#/module`): Jedes Modul ist eine abgeschlossene Aufgabe mit Ziel („5 richtige“). Eine Lehrkraft
 * wählt Module in einer Reihenfolge und gibt sie als Link weiter. Der Link trägt alles (Kennungen und Titel), der Stand
 * bleibt im Browser des Kindes; nichts geht an einen Server.
 */

const KEY = 'brett-und-blatt:module';
export const PATH_MAX = 20;
export const TITLE_MAX = 60;

export type ModuleProgress = Record<string, number>;

export function loadModuleProgress(): ModuleProgress {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as unknown;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
    return Object.fromEntries(Object.entries(raw).filter((e): e is [string, number] => typeof e[1] === 'number' && e[1] > 0));
  } catch {
    return {};
  }
}

export function saveModuleProgress(progress: ModuleProgress): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(progress));
  } catch {
    // Ohne Speicher gilt der Stand nur bis zum Schließen.
  }
}

/** Kennungen aus dem Link: nur bekannte, jede einmal, höchstens `PATH_MAX`. */
export function readPath(list: string | undefined, known: ReadonlySet<string>): string[] {
  return [...new Set((list ?? '').split(','))].filter((id) => known.has(id)).slice(0, PATH_MAX);
}

const query = (ids: readonly string[], title: string) => `m=${ids.join(',')}${title.trim() ? `&t=${encodeURIComponent(title.trim().slice(0, TITLE_MAX))}` : ''}`;

export const pathHash = (ids: readonly string[], title = '') => `#/module/weg?${query(ids, title)}`;

export const moduleHash = (id: string, ids: readonly string[] = [], title = '') => `#/module/${id}${ids.length ? `?${query(ids, title)}` : ''}`;

/** Schiebt den Eintrag an `index` um eine Stelle nach oben (-1) oder unten (+1). */
export function moved<T>(list: readonly T[], index: number, by: -1 | 1): T[] {
  const next = [...list];
  const to = index + by;
  if (to < 0 || to >= next.length || index < 0 || index >= next.length) return next;
  [next[index], next[to]] = [next[to]!, next[index]!];
  return next;
}
