/**
 * Regeln der Tüftelwerkstatt. Gebaut wird Zug für Zug, `run` rechnet den Bau von Anfang an mit dem
 * Fabrikkern durch. Gespeichert wird nur der Bau; das Rechengebiet entsteht bei Bedarf neu.
 */
import type { Actor, MoveResult, Result, SeatId } from '@brett-und-blatt/engine';
import {
  advanceSite, applyCommand, BUILDING, BUILDINGS, createSite, laneValue, takeFromStore, TICKS_PER_MINUTE,
  type BuildingKey, type Command, type Dir, type Edit, type Site,
} from '@brett-und-blatt/fabrik';
import { HEIGHT, needOf, puzzleOf, WIDTH, type Goal, type Puzzle } from './puzzles';

/** Danach gibt es nur noch `run` und `finish`. */
export const MAX_BUILD_MOVES = 1500;
export const MAX_MINUTES = 10;
/** So viele Minuten hintereinander muss jedes Ziel erreicht werden. */
export const STREAK = 3;
const MAX_CELLS = WIDTH * HEIGHT;

export interface MoveCell {
  at: number;
  /** 0 Osten, 1 Süden, 2 Westen, 3 Norden. */
  dir: Dir;
  /** Obere Bahn einer Brücke. */
  bridge?: true;
}

/** Weiche oder Zusammenführung, die ein liegendes Bahnfeld ersetzt. */
export interface MoveRouter {
  at: number;
  part: 'splitter' | 'merger' | 'sorter';
  /** Nur Sortierweiche: Diese Ware fährt geradeaus. */
  filter?: number;
}

export type BuildMove =
  /** `routers`: Wo die Bahn von einer anderen abzweigt oder in sie mündet, alles in einem Zug. */
  | { type: 'belt'; cells: MoveCell[]; routers?: MoveRouter[] }
  | { type: 'place'; part: BuildingKey; at: number; recipe?: number; filter?: number }
  | { type: 'remove'; cells: number[] }
  | { type: 'configure'; id: number; recipe?: number; filter?: number | null };

export type TinkerMove = BuildMove | { type: 'undo' } | { type: 'run' } | { type: 'finish' };

/** `[Spur, Wert]` wie im Kern: Spur = Feld * 2, auf der Brücke + 1. */
export type BeltRow = [lane: number, value: number];
export type BuildingRow = [id: number, type: number, at: number, recipe: number, filter: number];

export interface RunResult {
  /** Je gerechneter Spielminute die angekommene Menge je Ziel des Auftrags. */
  minutes: number[][];
  solved: boolean;
}

export interface TinkerState {
  puzzle: string;
  belts: BeltRow[];
  /** Feste Gebäude zuerst (Kennung 1 bis Anzahl). */
  buildings: BuildingRow[];
  /** Gegenänderungen für `undo`, jüngste zuletzt. */
  history: Edit[];
  /** Zahl der Bauzüge. */
  moves: number;
  /** Ergebnis des letzten Laufs, gilt nur für den jetzigen Bau. */
  run: RunResult | null;
  done: boolean;
}

/** Ein frisches Rechengebiet mit dem Bau des Stands, Takt 0. Brett und Abspielen nutzen dasselbe. */
export function createRunSite(state: Pick<TinkerState, 'puzzle' | 'belts' | 'buildings'>): Site {
  const puzzle = puzzleOf(state.puzzle);
  const site = createSite({
    id: 1, key: 'tinker-workshop', name: puzzle.name, width: WIDTH, height: HEIGHT, blocked: puzzle.blocked,
    maxMachines: MAX_CELLS, maxBelts: 2 * MAX_CELLS, stockLimit: 500, charged: false,
  });
  const built = applyCommand(site, {
    kind: 'edit',
    edit: {
      lanes: state.belts,
      addBuildings: state.buildings.map(([id, type, at, recipe, filter]) => ({ id, type, at, recipe, filter })),
    },
  });
  // `nothing`: Der Bau ist leer.
  if (!built.ok && built.reason !== 'nothing') throw new Error(`Bau passt nicht: ${built.reason}`);
  return site;
}

function readBuild(site: Site): Pick<TinkerState, 'belts' | 'buildings'> {
  const belts: BeltRow[] = [];
  site.lanes.forEach((value, lane) => value && belts.push([lane, value]));
  const buildings = [...site.buildings.values()]
    .sort((a, b) => a.id - b.id)
    .map((b): BuildingRow => [b.id, b.type.id, b.at, b.recipe?.id ?? -1, b.filter]);
  return { belts, buildings };
}

export function setup(puzzleId: string): TinkerState {
  const puzzle = puzzleOf(puzzleId);
  const empty = { puzzle: puzzle.id, belts: [], buildings: [] };
  const site = createRunSite(empty);
  for (const fixed of puzzle.fixed) {
    const result = applyCommand(site, { kind: 'place', type: BUILDING[fixed.part], at: fixed.at, filter: fixed.filter });
    if (!result.ok) throw new Error(`Auftrag ${puzzle.id}: ${result.reason}`);
  }
  let state: TinkerState = { ...empty, ...readBuild(site), history: [], moves: 0, run: null, done: false };
  for (const move of puzzle.start ?? []) state = applyMove(state, 0, move).state;
  return { ...state, history: [], moves: 0 };
}

/** Zählstand eines Laufs: am Ziel Angekommenes und die letzte Ladung jedes Wagens. */
export interface Tally {
  base: number[];
  loads: number[];
}
export const newTally = (goals: readonly Goal[]): Tally => ({ base: goals.map(() => 0), loads: goals.map(() => 0) });

/** Schließt die Minute ab, bis zu der `site` gerechnet ist: Die Wagen fahren vor, je Ziel kommt, was zählt. */
export function closeMinute(site: Site, goals: readonly Goal[], minute: number, tally: Tally): number[] {
  return goals.map((goal, i) => {
    if (goal.wagon) {
      if (minute % goal.wagon.every === 0) tally.loads[i] = takeFromStore(site, goal.target, goal.ware, goal.wagon.amount);
      return tally.loads[i]!;
    }
    const total = site.buildings.get(goal.target)!.total;
    const count = total - tally.base[i]!;
    tally.base[i] = total;
    return count;
  });
}

/** Rechnet den Bau bis zu zehn Spielminuten. */
export function simulate(state: TinkerState): RunResult {
  const { goals } = puzzleOf(state.puzzle);
  const site = createRunSite(state);
  const tally = newTally(goals);
  const minutes: number[][] = [];
  let streak = 0;
  for (let minute = 1; minute <= MAX_MINUTES && streak < STREAK; minute++) {
    advanceSite(site, minute * TICKS_PER_MINUTE);
    const counts = closeMinute(site, goals, minute, tally);
    minutes.push(counts);
    streak = counts.every((n, i) => n >= needOf(goals[i]!)) ? streak + 1 : 0;
  }
  return { minutes, solved: streak >= STREAK };
}

/** Belegte Felder ohne die festen Gebäude; eine Kreuzung zählt einmal. */
export function usedCells(state: TinkerState): number {
  const cells = new Set(state.belts.map(([lane]) => lane >> 1));
  for (const [, type, at] of state.buildings.slice(puzzleOf(state.puzzle).fixed.length)) {
    const { width, height } = BUILDINGS[type]!;
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) cells.add(at + y * WIDTH + x);
  }
  return cells.size;
}

const isCell = (n: unknown): boolean => Number.isInteger(n) && (n as number) >= 0 && (n as number) < MAX_CELLS;
const optionalId = (n: unknown): boolean => n === undefined || Number.isInteger(n);
const isCellList = <T>(list: T[], cell: (item: T) => unknown): boolean =>
  Array.isArray(list) && list.length > 0 && list.length <= MAX_CELLS && list.every((item) => isCell(cell(item)));

const ROUTERS: readonly BuildingKey[] = ['splitter', 'merger'];

/** Setzt Weichen und Zusammenführungen anstelle liegender Bahnfelder. Auf einer Kreuzung geht das nicht. */
function routerEdit(site: Site, routers: readonly MoveRouter[], lanes: BeltRow[]): Command | null {
  if (routers.some((r) => site.lanes[r.at * 2 + 1])) return null;
  return {
    kind: 'edit',
    edit: {
      lanes: [...lanes, ...routers.filter((r) => site.lanes[r.at * 2]).map((r): BeltRow => [r.at * 2, 0])],
      addBuildings: routers.map((r, i) => ({ id: site.nextBuilding + i, type: BUILDING[r.part], at: r.at, recipe: -1, filter: r.filter ?? -1 })),
    },
  };
}

/** Übersetzt einen Bauzug in einen Befehl des Kerns, null bei unerlaubter Form oder festen Teilen. */
function commandFor(puzzle: Puzzle, site: Site, move: BuildMove): Command | null {
  const fixed = puzzle.fixed.length;
  switch (move.type) {
    case 'belt':
      if (!isCellList(move.cells, (c) => c?.at) || !move.cells.every((c) => [0, 1, 2, 3].includes(c.dir))) return null;
      if (move.routers === undefined) return { kind: 'belt', cells: move.cells.map((c) => ({ at: c.at, dir: c.dir, tier: 1, ...(c.bridge ? { bridge: true as const } : {}) })) };
      if (!isCellList(move.routers, (r) => r?.at) || !move.routers.every((r) => ROUTERS.includes(r.part) && puzzle.parts.includes(r.part))) return null;
      return routerEdit(site, move.routers, move.cells.map((c) => [c.at * 2 + (c.bridge ? 1 : 0), moveValue(c)]));
    case 'place':
      if (!puzzle.parts.includes(move.part) || !isCell(move.at) || !optionalId(move.recipe) || !optionalId(move.filter)) return null;
      if (move.part === 'sorter' && !(move.filter !== undefined && puzzle.sorts?.includes(move.filter))) return null;
      if ((ROUTERS.includes(move.part) || move.part === 'sorter') && site.lanes[move.at * 2]) {
        if (move.recipe !== undefined || (move.part !== 'sorter' && move.filter !== undefined)) return null;
        return routerEdit(site, [{ at: move.at, part: move.part as MoveRouter['part'], filter: move.filter }], []);
      }
      return { kind: 'place', type: BUILDING[move.part], at: move.at, recipe: move.recipe, filter: move.filter };
    case 'remove':
      return isCellList(move.cells, (c) => c) ? { kind: 'remove', cells: move.cells } : null;
    case 'configure':
      if (!Number.isInteger(move.id) || move.id <= fixed || !optionalId(move.recipe) || (move.filter !== null && !optionalId(move.filter))) return null;
      return { kind: 'configure', id: move.id, recipe: move.recipe, filter: move.filter };
    default:
      return null;
  }
}

/** Führt den Zug aus, null wenn er nicht erlaubt ist. */
export function tryMove(state: TinkerState, actor: Actor, move: TinkerMove): MoveResult<TinkerState> | null {
  if (actor !== 0 || state.done || typeof move !== 'object' || move === null) return null;
  if (move.type === 'finish') return { state: { ...state, done: true }, events: [{ type: 'finished' }] };
  if (move.type === 'run') {
    const run = simulate(state);
    return { state: { ...state, run }, events: [{ type: 'ran', solved: run.solved }] };
  }
  if (state.moves >= MAX_BUILD_MOVES) return null;
  const puzzle = puzzleOf(state.puzzle);
  const site = createRunSite(state);
  let command: Command | null;
  if (move.type === 'undo') {
    const edit = state.history[state.history.length - 1];
    command = edit ? { kind: 'edit', edit } : null;
  } else command = commandFor(puzzle, site, move);
  if (!command) return null;
  const result = applyCommand(site, command);
  if (!result.ok) return null;
  // Feste Gebäude bleiben stehen.
  if (result.undo.addBuildings?.some((b) => b.id <= puzzle.fixed.length)) return null;
  const history = move.type === 'undo'
    ? state.history.slice(0, -1)
    : [...state.history, withoutRunState(result.undo)];
  return {
    state: { ...state, ...readBuild(site), history, moves: state.moves + 1, run: null },
    events: [{ type: move.type === 'undo' ? 'undone' : 'built' }],
  };
}

/** Im Bauzustand laufen die Werkstätten nie, ihr Zustand muss nicht mitgespeichert werden. */
const withoutRunState = (edit: Edit): Edit =>
  edit.addBuildings ? { ...edit, addBuildings: edit.addBuildings.map(({ state: _, ...b }) => b) } : edit;

export function applyMove(state: TinkerState, actor: Actor, move: TinkerMove): MoveResult<TinkerState> {
  const next = tryMove(state, actor, move);
  if (!next) throw new Error('Dieser Zug ist nicht erlaubt.');
  return next;
}

export const currentPlayers = (state: TinkerState): Actor[] => (state.done ? [] : [0]);

/**
 * Eine kleine Auswahl gültiger Züge; alle Bauzüge lassen sich nicht sinnvoll aufzählen, `isLegal`
 * prüft jeden genau. `finish` ist immer dabei, damit Zufallspartien enden.
 */
export function legalMoves(state: TinkerState, actor: Actor): TinkerMove[] {
  if (actor !== 0 || state.done) return [];
  const moves: TinkerMove[] = [{ type: 'finish' }, { type: 'run' }];
  if (state.moves >= MAX_BUILD_MOVES) return moves;
  if (state.history.length > 0) moves.push({ type: 'undo' });
  const puzzle = puzzleOf(state.puzzle);
  const taken = new Set([...puzzle.blocked, ...state.belts.map(([lane]) => lane >> 1)]);
  for (const [, type, at] of state.buildings) {
    const { width, height } = BUILDINGS[type]!;
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) taken.add(at + y * WIDTH + x);
  }
  const free = (at: number, size: number): boolean => {
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const cell = at + y * WIDTH + x;
        if ((at % WIDTH) + x >= WIDTH || cell >= MAX_CELLS || taken.has(cell)) return false;
      }
    }
    return true;
  };
  const cells = Array.from({ length: MAX_CELLS }, (_, i) => i);
  // Verschiedene Stellen je nach Zugzahl, damit Zufallspartien das Brett füllen.
  const from = (state.moves * 17) % MAX_CELLS;
  const order = [...cells.slice(from), ...cells.slice(0, from)];
  const spot = order.find((at) => free(at, 1));
  if (spot !== undefined) moves.push({ type: 'belt', cells: [{ at: spot, dir: (state.moves % 4) as Dir }] });
  for (const part of puzzle.parts) {
    const at = order.find((cell) => free(cell, BUILDINGS[BUILDING[part]]!.width));
    if (at !== undefined) moves.push({ type: 'place', part, at, ...(part === 'sorter' ? { filter: puzzle.sorts![0]! } : {}) });
  }
  const own = state.buildings[puzzle.fixed.length]?.[2] ?? (state.belts[0] ? state.belts[0][0] >> 1 : undefined);
  if (own !== undefined) moves.push({ type: 'remove', cells: [own] });
  return moves;
}

export function result(state: TinkerState): Result | null {
  if (!state.done) return null;
  return state.run?.solved ? { kind: 'win', winners: [0] } : { kind: 'loss', reason: 'Noch nicht fertig' };
}

export const dailyScore = (state: TinkerState, seat: SeatId): number | null =>
  seat === 0 && state.done && state.run?.solved ? usedCells(state) : null;

const marks = new Map<string, { cells: number; minutes: number }[]>();

/** Belegte Felder und Spielminuten der Musterlösungen, für die Ergebniskarte. */
export function solutionMarks(puzzleId: string): { cells: number; minutes: number }[] {
  const puzzle = puzzleOf(puzzleId);
  let list = marks.get(puzzle.id);
  if (!list) {
    list = puzzle.solutions.map((solution) => {
      const state = solution.reduce((s: TinkerState, move) => applyMove(s, 0, move).state, setup(puzzle.id));
      return { cells: usedCells(state), minutes: simulate(state).minutes.length };
    });
    marks.set(puzzle.id, list);
  }
  return list;
}

/** Wert einer Spur für den Vergleich mit einem Zug. */
export const moveValue = (cell: MoveCell): number => laneValue(cell.dir, 1);
