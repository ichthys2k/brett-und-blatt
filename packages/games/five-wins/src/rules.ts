/**
 * Die Regeln von „5 gewinnt“: eigene Fassung eines Lege- und Schiebespiels ohne festes Brett.
 * Die Plättchen liegen auf einem gedachten, unbegrenzten Raster; (0, 0) ist das erste Plättchen.
 */
import type { Actor, GameEvent, MoveResult, Options, Result, SeatId } from '@brett-und-blatt/engine';

/** Größte Breite und Höhe der ausgelegten Fläche, damit sie auch auf dem Handy lesbar bleibt. */
export const MAX_SPAN = 11;
export const WIN_LENGTH = 5;
/** Versetzungen je Person, danach endet die Partie unentschieden. */
export const SHIFTS_PER_SEAT = 40;
export const DIRECTIONS: readonly (readonly [number, number])[] = [
  [1, 0],
  [0, 1],
  [1, 1],
  [1, -1],
];
const SIDES: readonly (readonly [number, number])[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

export interface Tile {
  /** Feste Kennung (für Animationen und den 3D-Tisch). */
  id: string;
  seat: SeatId;
  x: number;
  y: number;
}

export interface FiveWinsState {
  tiles: Tile[];
  /** Noch nicht gelegte Plättchen je Platz. */
  supply: number[];
  turn: SeatId;
  /** Bisherige Versetzungen aller Plätze zusammen. */
  shifts: number;
  winner: SeatId | null;
  winLine: [number, number][] | null;
  /** Zuletzt gelegtes oder versetztes Plättchen. */
  last: string | null;
}

export type FiveWinsMove = { type: 'place'; x: number; y: number } | { type: 'shift'; fromX: number; fromY: number; x: number; y: number };

export const key = (x: number, y: number): string => `${x},${y}`;

export function setup(seats: number, options: Options = {}): FiveWinsState {
  const count = Number(options.tiles ?? '12') || 12;
  return { tiles: [], supply: Array<number>(seats).fill(count), turn: 0, shifts: 0, winner: null, winLine: null, last: null };
}

export function result(state: FiveWinsState): Result | null {
  if (state.winner !== null) return { kind: 'win', winners: [state.winner] };
  if (state.shifts >= SHIFTS_PER_SEAT * state.supply.length) return { kind: 'draw', reason: 'Zu lange ohne Fünferreihe' };
  return null;
}

export function currentPlayers(state: FiveWinsState): Actor[] {
  return result(state) ? [] : [state.turn];
}

/** Feld als Zahl (viel schneller als Text; Plättchen wandern nie so weit). */
const cellId = (x: number, y: number): number => (x + 2048) * 4096 + y + 2048;
const STEPS = [4096, -4096, 1, -1];

/** Hängen die übrigen Felder ohne `without` über ganze Kanten zusammen? */
function connectedWithout(used: ReadonlySet<number>, without: number): boolean {
  const open = new Set(used);
  open.delete(without);
  const first = open.values().next().value;
  if (first === undefined) return true;
  open.delete(first);
  const stack = [first];
  while (stack.length > 0) {
    const at = stack.pop()!;
    for (const step of STEPS) if (open.delete(at + step)) stack.push(at + step);
  }
  return open.size === 0;
}

/** Alle freien Nachbarfelder, zeilenweise sortiert (ohne die Flächengrenze). */
function neighbours(tiles: readonly Tile[], used: ReadonlySet<number>): [number, number][] {
  const spots = new Map<number, [number, number]>();
  for (const t of tiles) {
    for (const [dx, dy] of SIDES) {
      const id = cellId(t.x + dx, t.y + dy);
      if (!used.has(id)) spots.set(id, [t.x + dx, t.y + dy]);
    }
  }
  return [...spots.values()].sort((a, b) => a[1] - b[1] || a[0] - b[0]);
}

/** Bleibt die Fläche mit einem Plättchen auf (x, y) höchstens MAX_SPAN groß? */
function fits(tiles: readonly Tile[], skip: Tile | null): (x: number, y: number) => boolean {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const t of tiles) {
    if (t === skip) continue;
    minX = Math.min(minX, t.x);
    maxX = Math.max(maxX, t.x);
    minY = Math.min(minY, t.y);
    maxY = Math.max(maxY, t.y);
  }
  return (x, y) => Math.max(maxX, x) - Math.min(minX, x) < MAX_SPAN && Math.max(maxY, y) - Math.min(minY, y) < MAX_SPAN;
}

/** Freie Felder, an denen ein Plättchen an die liegenden anschließen darf. */
export function openSpots(tiles: readonly Tile[]): [number, number][] {
  if (tiles.length === 0) return [[0, 0]];
  const inside = fits(tiles, null);
  return neighbours(tiles, new Set(tiles.map((t) => cellId(t.x, t.y)))).filter(([x, y]) => inside(x, y));
}

/** Züge eines Platzes, ohne zu prüfen, ob er an der Reihe ist (auch für die Vorschau der Bots). */
export function movesFor(state: FiveWinsState, seat: SeatId, wanted: (tile: Tile) => boolean = () => true, enough = Infinity): FiveWinsMove[] {
  if (state.supply[seat]! > 0) return openSpots(state.tiles).map(([x, y]) => ({ type: 'place', x, y }));
  const moves: FiveWinsMove[] = [];
  const used = new Set(state.tiles.map((t) => cellId(t.x, t.y)));
  const around = neighbours(state.tiles, used);
  for (const tile of state.tiles) {
    if (tile.seat !== seat || !wanted(tile)) continue;
    if (moves.length >= enough) break;
    const own = cellId(tile.x, tile.y);
    if (!connectedWithout(used, own)) continue;
    const inside = fits(state.tiles, tile);
    for (const [x, y] of around) {
      const id = cellId(x, y);
      // Das Ziel muss an ein anderes Plättchen grenzen, nicht nur an den bisherigen Platz.
      if (STEPS.some((step) => id + step !== own && used.has(id + step)) && inside(x, y)) moves.push({ type: 'shift', fromX: tile.x, fromY: tile.y, x, y });
    }
  }
  return moves;
}

export function legalMoves(state: FiveWinsState, actor: Actor): FiveWinsMove[] {
  if (actor === 'system' || actor !== state.turn || result(state)) return [];
  return movesFor(state, actor);
}

/** Die Reihe aus mindestens fünf Plättchen durch (x, y), sonst null. */
export function lineThrough(tiles: readonly Tile[], seat: SeatId, x: number, y: number): [number, number][] | null {
  const own = new Set(tiles.filter((t) => t.seat === seat).map((t) => key(t.x, t.y)));
  for (const [dx, dy] of DIRECTIONS) {
    const line: [number, number][] = [[x, y]];
    for (const way of [1, -1]) {
      for (let i = 1; own.has(key(x + way * i * dx, y + way * i * dy)); i++) line.push([x + way * i * dx, y + way * i * dy]);
    }
    if (line.length >= WIN_LENGTH) return line.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  }
  return null;
}

/** Die Plättchen nach dem Zug (ohne Prüfung, ob er erlaubt ist). */
export function tilesAfter(state: FiveWinsState, seat: SeatId, move: FiveWinsMove): Tile[] {
  if (move.type === 'place') {
    const n = state.tiles.filter((t) => t.seat === seat).length;
    return [...state.tiles, { id: `${seat}-${n}`, seat, x: move.x, y: move.y }];
  }
  return state.tiles.map((t) => (t.x === move.fromX && t.y === move.fromY ? { ...t, x: move.x, y: move.y } : t));
}

const sameMove = (a: FiveWinsMove, b: FiveWinsMove): boolean =>
  a.type === b.type && a.x === b.x && a.y === b.y && (a.type === 'place' || (b.type === 'shift' && a.fromX === b.fromX && a.fromY === b.fromY));

export function applyMove(state: FiveWinsState, actor: Actor, move: FiveWinsMove): MoveResult<FiveWinsState> {
  if (actor === 'system' || actor !== state.turn || result(state)) throw new Error('Du bist nicht am Zug.');
  // Beim Versetzen nur das genannte Plättchen durchrechnen.
  const named = (t: Tile) => move.type === 'shift' && t.x === move.fromX && t.y === move.fromY;
  if (!movesFor(state, actor, named).some((m) => sameMove(m, move))) throw new Error('Dorthin darf das Plättchen nicht.');

  const tiles = tilesAfter(state, actor, move);
  const supply = state.supply.map((n, seat) => (seat === actor && move.type === 'place' ? n - 1 : n));
  const moved = tiles.find((t) => t.x === move.x && t.y === move.y)!;
  const events: GameEvent[] = [{ type: move.type === 'place' ? 'placed' : 'moved', seat: actor, x: move.x, y: move.y }];
  const winLine = lineThrough(tiles, actor, move.x, move.y);
  if (winLine) events.push({ type: 'win', seat: actor });

  const next: FiveWinsState = {
    tiles,
    supply,
    turn: actor,
    shifts: state.shifts + (move.type === 'shift' ? 1 : 0),
    winner: winLine ? actor : null,
    winLine,
    last: moved.id,
  };
  // Wer nichts versetzen kann (alle eigenen Plättchen halten das Feld zusammen), setzt aus. Irgendwer kann immer.
  const seats = supply.length;
  for (let step = 1; step <= seats; step++) {
    next.turn = (actor + step) % seats;
    if (winLine || movesFor(next, next.turn, undefined, 1).length > 0) break;
  }
  return { state: next, events };
}

/** Der sichtbare Ausschnitt: ein Quadrat rund um die Plättchen mit allen erlaubten Anlegefeldern. */
export function viewWindow(state: FiveWinsState): { x0: number; y0: number; size: number } {
  if (state.tiles.length === 0) return { x0: -2, y0: -2, size: 5 };
  const span = (values: number[]) => {
    const min = Math.min(...values);
    const max = Math.max(...values);
    const lo = Math.max(min - 1, max - MAX_SPAN);
    const hi = Math.min(max + 1, min + MAX_SPAN);
    return { lo, length: hi - lo + 1 };
  };
  const x = span(state.tiles.map((t) => t.x));
  const y = span(state.tiles.map((t) => t.y));
  const size = Math.max(5, x.length, y.length);
  return { x0: x.lo - Math.floor((size - x.length) / 2), y0: y.lo - Math.floor((size - y.length) / 2), size };
}
