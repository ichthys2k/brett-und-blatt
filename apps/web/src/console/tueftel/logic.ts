/* Was die Seite der Tüftelrätsel vom Bedienen wissen muss. Rein, ohne DOM; gerechnet wird in `packages/tueftelraetsel`. */
import { BUILDING, BUILDINGS, type BuildingKey, type Dir, type WareKey } from '@brett-und-blatt/fabrik';
import type { Action, Point, Riddle, Session } from '@brett-und-blatt/tueftelraetsel';

export const SOLVED_KEY = 'brett-und-blatt:tueftel';

export function readSolved(): readonly string[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(SOLVED_KEY) ?? '[]');
    return Array.isArray(list) ? list.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export function markSolved(id: string): void {
  try {
    localStorage.setItem(SOLVED_KEY, JSON.stringify([...new Set([...readSolved(), id])]));
  } catch {
    // Voller oder gesperrter Speicher: Das Rätsel ist trotzdem gelöst.
  }
}

/** Alle Handgriffe, die im Rätsel irgendwo vorkommen. */
const allActions = (riddle: Riddle): Action[] => [...(riddle.broken ?? []), ...riddle.solutions.flat()];

/** Waren, zwischen denen man bei diesem Teil wählt: was die Sortierweiche geradeaus lässt oder der Handelsposten holt. */
export function choicesFor(riddle: Riddle, part: BuildingKey): { field: 'filter' | 'recipe'; wares: readonly WareKey[] } | null {
  const placed = [...allActions(riddle).flatMap((a) => (a.do === 'place' ? [a] : [])), ...riddle.fixed].filter((a) => a.part === part);
  for (const field of ['filter', 'recipe'] as const) {
    const wares = [...new Set(placed.flatMap((a) => a[field] ?? []))];
    if (wares.length > 0) return { field, wares };
  }
  return null;
}

/** Wie viele von diesem Teil noch bereitliegen. */
export function partsLeft({ riddle, site, fixedIds, start }: Session, part: BuildingKey): number {
  let built = 0;
  for (const b of site.buildings.values()) if (!fixedIds.includes(b.id) && b.type.id === BUILDING[part]) built++;
  return (start.parts.get(part) ?? 0) + (riddle.parts[part] ?? 0) - built;
}

export const nameOf = (part: BuildingKey): string => BUILDINGS[BUILDING[part]]!.name;

const towards = ([x, y]: Point, [tx, ty]: Point): Dir => (tx > x ? 0 : ty > y ? 1 : tx < x ? 2 : 3);

/** Alle Felder von Tipp zu Tipp; liegen zwei nicht in einer Reihe, geht es erst waagrecht, dann senkrecht. */
export function cellsAlong(taps: readonly Point[]): Point[] {
  const cells: Point[] = taps.slice(0, 1);
  for (const [tx, ty] of taps.slice(1)) {
    let [x, y] = cells[cells.length - 1]!;
    while (x !== tx) cells.push([(x += Math.sign(tx - x)), y]);
    while (y !== ty) cells.push([x, (y += Math.sign(ty - y))]);
  }
  return cells;
}

/**
 * Aus den Tipps ein Band. Tipps auf Gebäude am Anfang und Ende gehören nicht zum Band; am Ende zeigt es dorthin.
 * `turn` dreht das letzte Feld, wenn es nicht auf ein Gebäude zeigt. `null`, wenn kein freies Feld dabei ist.
 */
export function bandFrom(taps: readonly Point[], occupied: (p: Point) => boolean, turn: number, bridge: boolean): Extract<Action, { do: 'belt' }> | null {
  const cells = cellsAlong(taps);
  let from = 0;
  while (from < cells.length && occupied(cells[from]!)) from++;
  let to = cells.length;
  while (to > from && occupied(cells[to - 1]!)) to--;
  const path = cells.slice(from, to);
  if (path.length === 0) return null;
  const last = path[path.length - 1]!;
  const next = cells[to] ?? null;
  const straight = path.length > 1 ? towards(path[path.length - 2]!, last) : from > 0 ? towards(cells[from - 1]!, last) : 0;
  const end = (((next ? towards(last, next) : straight) + turn) % 4) as Dir;
  return { do: 'belt', path, end, ...(bridge ? { bridge: true as const } : {}) };
}

/** Von welcher Tafel in der Stadt man kam, damit „Zurück zum Platz“ wieder dorthin führt (nur diese Sitzung). */
const HERKUNFT_KEY = 'brett-und-blatt:tueftel-herkunft';

export function merkeHerkunft(id: string, zurueck: string): void {
  try {
    globalThis.sessionStorage?.setItem(HERKUNFT_KEY, JSON.stringify({ id, zurueck }));
  } catch {
    /* ohne Speicher führt nur „Zurück nach Mutschelbach“ */
  }
}

export function herkunft(id: string): string | null {
  try {
    const merk = JSON.parse(globalThis.sessionStorage?.getItem(HERKUNFT_KEY) ?? 'null') as { id?: unknown; zurueck?: unknown } | null;
    return merk?.id === id && typeof merk.zurueck === 'string' && merk.zurueck.startsWith('#/welt/') ? merk.zurueck : null;
  } catch {
    return null;
  }
}
