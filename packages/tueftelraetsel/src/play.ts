/**
 * Ein Rätsel spielen: Ausgangslage bauen, Handgriffe anwenden und zurücknehmen, mit dem Fabrikkern nachrechnen. Die Welt
 * benutzt dieselben Funktionen wie die Prüfung, nichts wird doppelt entschieden.
 */
import {
  advanceSite, applyCommand, beltPath, BUILDING, BUILDINGS, createSite, laneValue, RECIPES, TICKS_PER_MINUTE, WARE,
  type BuildingKey, type Command, type Edit, type Refusal, type Site, type WareKey,
} from '@brett-und-blatt/fabrik';
import { placeEdit } from '@brett-und-blatt/fabrik/plan';
import type { Action, Goal, Point, Riddle } from './types';

/** Zentimeter je Höhenschritt. Bänder schaffen 5 Schritte je Feld. */
export const LEVEL_CM = 10;
/** So viele Zeitfenster hintereinander muss jedes Ziel erreicht werden. */
export const STREAK = 3;
export const MAX_WINDOWS = 10;

export type Problem = Refusal
  /** Teil liegt nicht bereit. */
  | 'parts'
  /** Zu viele Bandfelder. */
  | 'belts'
  /** Festes Gebäude. */
  | 'fixed'
  /** Außerhalb des Grabplatzes. */
  | 'no-dig'
  | 'outside';

export interface Session {
  riddle: Riddle;
  site: Site;
  /** Angenommene Handgriffe der spielenden Person. */
  actions: Action[];
  /** Gegenänderungen dazu, jüngste zuletzt. */
  history: Edit[];
  /** Kennungen der festen Gebäude, in der Reihenfolge von `fixed`. */
  fixedIds: number[];
  /** Ausgangslage: Zahl der Bandfelder und der beweglichen Gebäude je Art. */
  start: { belts: number; parts: ReadonlyMap<string, number> };
}

const size = (riddle: Riddle): [width: number, height: number] => [riddle.map[0]!.length, riddle.map.length];

export function parseLevels(riddle: Riddle): Int16Array | null {
  if (!riddle.levels) return null;
  const list = Int16Array.from(riddle.levels.join(''), (c) => parseInt(c, 36) * LEVEL_CM);
  return list.some((cm) => cm !== 0) ? list : null;
}

function cellsOf(riddle: Riddle, sign: string): number[] {
  return [...riddle.map.join('')].flatMap((c, i) => (c === sign ? [i] : []));
}

const cellAt = (riddle: Riddle, [x, y]: Point): number => {
  const [width, height] = size(riddle);
  return x >= 0 && y >= 0 && x < width && y < height ? y * width + x : -1;
};

function emptySite(riddle: Riddle): Site {
  const [width, height] = size(riddle);
  const streams = cellsOf(riddle, '~');
  return createSite({
    id: 1, key: riddle.id, name: riddle.title, width, height, blocked: cellsOf(riddle, '#'),
    ...(streams.length > 0 ? { streams: [{ cells: streams, flow: riddle.flow ?? 4 }] } : {}),
    ...(riddle.windy ? { windy: true as const } : {}),
    maxMachines: width * height, maxBelts: 2 * width * height, stockLimit: 500, charged: false,
  }, {}, 0, parseLevels(riddle));
}

const wareId = (ware: WareKey | undefined): number => (ware ? WARE[ware] : -1);

/** Rezept des Gebäudes, das diese Ware herstellt. */
function recipeFor(part: keyof typeof BUILDING, ware: WareKey): number {
  const id = RECIPES.findIndex((r) => r.building === BUILDING[part] && r.outputs.some(([w]) => w === WARE[ware]));
  if (id < 0) throw new Error(`${part} stellt ${ware} nicht her`);
  return id;
}

const inside = ([x, y]: Point, [[x0, y0], [x1, y1]]: readonly [Point, Point]): boolean => x >= x0 && y >= y0 && x <= x1 && y <= y1;

/** Übersetzt einen Handgriff in einen Befehl des Kerns. */
function commandOf(riddle: Riddle, site: Site, action: Action): Command | Problem {
  switch (action.do) {
    case 'belt': {
      if (action.path.some((p) => cellAt(riddle, p) < 0)) return 'outside';
      const cells = beltPath(site.width, action.path, action.end);
      return { kind: 'belt', cells: action.bridge ? cells.map((c) => ({ ...c, bridge: true as const })) : cells };
    }
    case 'place': {
      const cell = cellAt(riddle, action.at);
      if (cell < 0) return 'outside';
      const type = BUILDINGS[BUILDING[action.part]]!;
      const recipe = action.recipe ? recipeFor(action.part, action.recipe) : type.kind === 'machine' ? RECIPES.findIndex((r) => r.building === type.id) : -1;
      const router = type.kind === 'router' || type.kind === 'sorter';
      if (router && site.lanes[cell * 2]) {
        const { edit, reason } = placeEdit(site, type.id, cell, recipe, wareId(action.filter));
        return edit ? { kind: 'edit', edit } : (reason ?? 'occupied');
      }
      return { kind: 'place', type: type.id, at: cell, recipe, filter: wareId(action.filter) };
    }
    case 'remove': {
      const cells = action.cells.map((p) => cellAt(riddle, p));
      return cells.includes(-1) ? 'outside' : { kind: 'remove', cells };
    }
    case 'dig': {
      const [x0, y0] = action.from;
      const [x1, y1] = action.to ?? action.from;
      const heights: [number, number][] = [];
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const cell = cellAt(riddle, [x, y]);
          if (cell < 0) return 'outside';
          if (!riddle.dig?.some((area) => inside([x, y], area))) return 'no-dig';
          heights.push([cell, action.level * LEVEL_CM]);
        }
      }
      return { kind: 'edit', edit: { heights } };
    }
  }
}

/** Gebäude je Art ohne die festen. */
function movable(site: Site, fixedIds: readonly number[]): Map<string, number> {
  const count = new Map<string, number>();
  for (const b of site.buildings.values()) {
    if (fixedIds.includes(b.id)) continue;
    count.set(b.type.key, (count.get(b.type.key) ?? 0) + 1);
  }
  return count;
}

/** Wendet den Handgriff ohne die Grenzen des Rätsels an. `nothing` heißt, er ändert nichts. */
function perform(riddle: Riddle, site: Site, action: Action): Edit | Problem {
  const command = commandOf(riddle, site, action);
  if (typeof command === 'string') return command;
  const result = applyCommand(site, command);
  return result.ok ? result.undo : result.reason;
}

const revert = (site: Site, edit: Edit): void => {
  applyCommand(site, { kind: 'edit', edit });
};

/** Die Ausgangslage. Wirft, wenn die Daten nicht passen. */
export function startRiddle(riddle: Riddle): Session {
  const site = emptySite(riddle);
  const fixedIds = riddle.fixed.map((f, i) => {
    const id = site.nextBuilding;
    const done = perform(riddle, site, { do: 'place', ...f });
    if (typeof done === 'string') throw new Error(`${riddle.id}: festes Gebäude ${i} passt nicht (${done})`);
    return id;
  });
  riddle.broken?.forEach((action, i) => {
    const done = perform(riddle, site, action);
    if (typeof done === 'string') throw new Error(`${riddle.id}: Ausgangslage, Schritt ${i} passt nicht (${done})`);
  });
  return { riddle, site, actions: [], history: [], fixedIds, start: { belts: site.belts, parts: movable(site, fixedIds) } };
}

/** Führt einen Handgriff aus, `null`, wenn er gelungen ist, sonst der Grund. Dann bleibt alles, wie es war. */
export function act(session: Session, action: Action): Problem | null {
  const { riddle, site, fixedIds, start } = session;
  if (action.do === 'remove') {
    for (const p of action.cells) {
      const cell = cellAt(riddle, p);
      if (cell >= 0 && fixedIds.includes(site.owner[cell]!)) return 'fixed';
    }
  }
  const done = perform(riddle, site, action);
  if (typeof done === 'string') return done;
  let problem: Problem | null = null;
  for (const [part, n] of movable(site, fixedIds)) {
    if (n > (start.parts.get(part) ?? 0) + (riddle.parts[part as BuildingKey] ?? 0)) problem = 'parts';
  }
  if (riddle.belts !== undefined && site.belts > start.belts + riddle.belts) problem = 'belts';
  if (problem) {
    revert(site, done);
    return problem;
  }
  session.actions.push(action);
  session.history.push(done);
  return null;
}

/** Nimmt den letzten Handgriff zurück, kostenlos. */
export function undo(session: Session): boolean {
  const edit = session.history.pop();
  if (!edit) return false;
  session.actions.pop();
  revert(session.site, edit);
  return true;
}

export interface RunResult {
  /** Je Zeitfenster die angekommene Menge je Ziel. */
  windows: number[][];
  solved: boolean;
}

/** Rechnet den jetzigen Bau von vorn, bis alle Ziele dreimal hintereinander erreicht sind, höchstens `MAX_WINDOWS` Fenster. */
export function runRiddle(session: Session): RunResult {
  const { riddle } = session;
  const fresh = startRiddle(riddle);
  for (const action of session.actions) {
    const problem = act(fresh, action);
    if (problem) throw new Error(`${riddle.id}: Nachbau gescheitert (${problem})`);
  }
  const { site, fixedIds } = fresh;
  const every = goalWindow(riddle.goals);
  const seen = riddle.goals.map(() => 0);
  const windows: number[][] = [];
  let streak = 0;
  for (let i = 1; i <= MAX_WINDOWS && streak < STREAK; i++) {
    advanceSite(site, i * every * TICKS_PER_MINUTE);
    const counts = riddle.goals.map((goal, g) => {
      const total = site.buildings.get(fixedIds[goal.target]!)!.total;
      const count = total - seen[g]!;
      seen[g] = total;
      return count;
    });
    windows.push(counts);
    streak = counts.every((n, g) => n >= riddle.goals[g]!.amount) ? streak + 1 : 0;
  }
  return { windows, solved: streak >= STREAK };
}

/** Alle Ziele eines Rätsels zählen im selben Fenster. */
export const goalWindow = (goals: readonly Goal[]): number => goals[0]?.every ?? 1;
