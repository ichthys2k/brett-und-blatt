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

/** Hängen alle Felder über ganze Kanten zusammen? */
function connected(cells: readonly { x: number; y: number }[]): boolean {
  if (cells.length < 2) return true;
  const open = new Set(cells.map((c) => key(c.x, c.y)));
  const stack = [cells[0]!];
  open.delete(key(stack[0]!.x, stack[0]!.y));
  while (stack.length > 0) {
    const { x, y } = stack.pop()!;
    for (const [dx, dy] of SIDES) {
      if (open.delete(key(x + dx, y + dy))) stack.push({ x: x + dx, y: y + dy });
    }
  }
  return open.size === 0;
}

/** Freie Felder, an denen ein Plättchen an die liegenden anschließen darf. */
export function openSpots(tiles: readonly Tile[]): [number, number][] {
  if (tiles.length === 0) return [[0, 0]];
  const used = new Set(tiles.map((t) => key(t.x, t.y)));
  const xs = tiles.map((t) => t.x);
  const ys = tiles.map((t) => t.y);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const spots = new Map<string, [number, number]>();
  for (const t of tiles) {
    for (const [dx, dy] of SIDES) {
      const x = t.x + dx;
      const y = t.y + dy;
      if (used.has(key(x, y))) continue;
      if (Math.max(maxX, x) - Math.min(minX, x) >= MAX_SPAN || Math.max(maxY, y) - Math.min(minY, y) >= MAX_SPAN) continue;
      spots.set(key(x, y), [x, y]);
    }
  }
  return [...spots.values()].sort((a, b) => a[1] - b[1] || a[0] - b[0]);
}

/** Züge eines Platzes, ohne zu prüfen, ob er an der Reihe ist (auch für die Vorschau der Bots). */
export function movesFor(state: FiveWinsState, seat: SeatId): FiveWinsMove[] {
  if (state.supply[seat]! > 0) return openSpots(state.tiles).map(([x, y]) => ({ type: 'place', x, y }));
  const moves: FiveWinsMove[] = [];
  for (const tile of state.tiles) {
    if (tile.seat !== seat) continue;
    const rest = state.tiles.filter((t) => t !== tile);
    if (!connected(rest)) continue;
    for (const [x, y] of openSpots(rest)) {
      if (x !== tile.x || y !== tile.y) moves.push({ type: 'shift', fromX: tile.x, fromY: tile.y, x, y });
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
  if (!movesFor(state, actor).some((m) => sameMove(m, move))) throw new Error('Dorthin darf das Plättchen nicht.');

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
    if (winLine || movesFor(next, next.turn).length > 0) break;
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
