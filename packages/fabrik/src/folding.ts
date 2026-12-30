/**
 * Falten und Auseinanderfalten. `planFold` macht aus einem Rahmen um eine Kette eine einzige Änderung (`Edit`): Die Werkstätten
 * verschwinden, an ihrer Stelle steht ein gefaltetes Haus, und die Bahnen am Rand des Rahmens führen dorthin. `unfoldEdit`
 * ist der Weg zurück. Waren auf den inneren Bahnen und in den Werkstätten ruhen so lange im Haus.
 *
 * Das Rezept wird nicht geschätzt, sondern gerechnet: Eine Kopie der Kette läuft mit reichlich Zutaten und freien Ausgängen,
 * bis sich ihr Zustand genau wiederholt. Was in dieser Runde hinein- und herausging, ist das Rezept. Wiederholt sich in
 * zwei Spielstunden nichts, zählt der Durchschnitt der letzten zehn Minuten, Zutaten auf- und Produkte abgerundet.
 */
import { BUILDING, BUILDINGS, WARE } from './catalog';
import { captureState, createBuilding, register } from './commands';
import type { Edit, PlacedBuilding, Plot } from './commands';
import { FOLD_INPUTS, FOLD_OUTPUTS, FOLD_WORKSHOPS } from './fold';
import type { Fold } from './fold';
import { laneCell, laneDir, laneTier, laneValue, neighbour, opposite } from './grid';
import { canClimb, heightOf, levelOf, reaches } from './heights';
import { siteImage } from './image';
import { conducts, isDrive } from './power';
import { createSite, wake } from './site';
import type { BuildingNode, Site, Strand } from './site';
import { advanceSite } from './step';
import { buildingAhead, feeder, footprint, nextLane, rebuild, strandItems } from './topology';
import type { LaneItem } from './topology';
import { TICKS_PER_MINUTE } from './types';
import type { Amount, BuildingType, CellKey, Dir, LaneKey, Tick, WareId } from './types';

/** Warum sich ein Rahmen nicht falten lässt. */
export type FoldRefusal =
  /** Etwas steht nur zum Teil im Rahmen. */
  | 'half'
  /** Quelle, Werkhof oder Ziel im Rahmen. */
  | 'outside'
  /** Ein gefaltetes Haus lässt sich nicht noch einmal falten. */
  | 'folded'
  /** Ein großes Gerät kommt in kein Haus: Es steht ohne Kraft still, das Haus kann das nicht. */
  | 'heavy'
  /** Weniger als zwei oder mehr als 40 Werkstätten. */
  | 'few' | 'many'
  /** Auf einer Bahn kommen verschiedene Waren herein. */
  | 'mixed'
  /** Es kommt nichts hinein oder nichts heraus. */
  | 'idle'
  /** Zu viele Zutaten oder Produkte. */
  | 'inputs' | 'outputs'
  /** Eine Ware fährt nur hindurch. */
  | 'through';

export interface FoldArea {
  x: number;
  y: number;
  width: number;
  height: number;
  /** Werkstätten, Weichen und Lager, die ins Haus kommen. Räder und Wellen bleiben stehen. */
  buildings: number[];
  workshops: number;
}

const STEP = 20;
const LONGEST = 20 * TICKS_PER_MINUTE;
const AVERAGE = 10 * TICKS_PER_MINUTE;
/** So oft wird neu gemessen, solange sich Lager und Bahnen im Innern noch füllen. */
const ROUNDS = 6;
const AMPLE = 1e9;

/** Was zwischen den Ecken `a` und `b` gefaltet würde. Braucht nur den Bau, taugt also auch für das Geisterbild. */
export function foldArea(plot: Plot, a: CellKey, b: CellKey): FoldArea | FoldRefusal {
  const w = plot.width;
  const [x0, x1] = [Math.min(a % w, b % w), Math.max(a % w, b % w)];
  const [y0, y1] = [Math.min(Math.floor(a / w), Math.floor(b / w)), Math.max(Math.floor(a / w), Math.floor(b / w))];
  const found = new Set<number>();
  // Die Fläche schrumpft auf das, was wirklich hineinkommt.
  let [left, top, right, bottom] = [Infinity, Infinity, -1, -1];
  const cover = (x: number, y: number, width = 1, height = 1): void => {
    [left, top] = [Math.min(left, x), Math.min(top, y)];
    [right, bottom] = [Math.max(right, x + width), Math.max(bottom, y + height)];
  };
  let workshops = 0;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const cell = y * w + x;
      if (plot.lanes[cell * 2] || plot.lanes[cell * 2 + 1]) cover(x, y);
      const id = plot.owner[cell]!;
      if (!id || found.has(id)) continue;
      const { type, at, recipe } = plot.buildings.get(id)!;
      if (isDrive(type.kind)) continue;
      const [bx, by] = [at % w, Math.floor(at / w)];
      if (type.id === BUILDING.folded) return 'folded';
      if (type.heavy) return 'heavy';
      if (type.kind === 'yard' || type.kind === 'target' || type.kind === 'tip' || type.kind === 'scoop' || (type.kind === 'machine' && recipe!.inputs.length === 0)) return 'outside';
      if (bx < x0 || by < y0 || bx + type.width - 1 > x1 || by + type.height - 1 > y1) return 'half';
      found.add(id);
      cover(bx, by, type.width, type.height);
      if (type.kind === 'machine') workshops++;
    }
  }
  if (workshops < 2) return 'few';
  if (workshops > FOLD_WORKSHOPS) return 'many';
  return { x: left, y: top, width: right - left, height: bottom - top, buildings: [...found].sort((p, q) => p - q), workshops };
}

// ---------------------------------------------------------------- Rand des Rahmens

/** Welche Waren jeder Strang führen kann, allein aus dem Bau abgeleitet. */
function possibleWares(site: Site): Map<Strand, Set<WareId>> {
  const wares = new Map<Strand, Set<WareId>>([...site.strands.values()].map((s) => [s, new Set()]));
  const todo = [...site.strands.values()];
  const give = (s: Strand, ware: WareId): void => {
    const known = wares.get(s)!;
    if (known.has(ware)) return;
    known.add(ware);
    todo.push(s);
  };
  for (const b of site.buildings.values()) {
    const made = b.recipe ? b.recipe.outputs.map(([ware]) => ware) : (b.type.kind === 'yard' || b.type.kind === 'store') && b.filter >= 0 ? [b.filter] : b.type.kind === 'scoop' ? [WARE.soil] : [];
    for (const s of b.outs) for (const ware of made) give(s, ware);
  }
  while (todo.length > 0) {
    const s = todo.pop()!;
    const node = s.to;
    if (!node) continue;
    const b = node.kind === 'building' ? (node as BuildingNode) : null;
    if (b && (b.recipe || b.type.kind === 'yard' || b.type.kind === 'target' || b.type.kind === 'tip' || b.type.kind === 'scoop' || (b.type.kind === 'store' && b.filter >= 0))) continue;
    for (const out of node.outs) {
      for (const ware of wares.get(s)!) {
        if (b?.type.kind === 'sorter' && b.filter >= 0 && (out.fromPort >> 3 === s.endDir) !== (ware === b.filter)) continue;
        give(out, ware);
      }
    }
  }
  return wares;
}

/** Übergang am Rand: Feld im Rahmen, Feld davor und die Richtung, in der die Ware fährt. */
interface Gate {
  inner: CellKey;
  outer: CellKey;
  dir: Dir;
  /** Spur außen, -1, wenn dort ein Gebäude steht. */
  lane: LaneKey;
  tier: 1 | 2;
  ware: WareId;
}

function gatesOf(site: Site, area: FoldArea): { ins: Gate[]; outs: Gate[] } | FoldRefusal {
  const inner = new Set(area.buildings);
  const inside = (cell: CellKey): boolean => {
    const [x, y] = [(cell % site.width) - area.x, Math.floor(cell / site.width) - area.y];
    return x >= 0 && y >= 0 && x < area.width && y < area.height;
  };
  const wares = possibleWares(site);
  const waresOn = (lane: LaneKey): WareId[] => [...wares.get(site.laneStrand[lane]!)!];
  const ahead = (lane: LaneKey): CellKey => neighbour(laneCell(lane), laneDir(site.lanes[lane]!), site.width, site.height);
  const houseAhead = (lane: LaneKey): number => {
    const id = buildingAhead(site, lane);
    return id && !isDrive(site.buildings.get(id)!.type.kind) ? id : 0;
  };
  const ins: Gate[] = [];
  const outs: Gate[] = [];
  let mixed = false;
  const enter = (gate: Omit<Gate, 'ware'>, source: LaneKey): void => {
    const [ware, ...more] = waresOn(source);
    if (more.length > 0) mixed = true;
    // Kommt hier nie etwas an, spielt der Eingang keine Rolle.
    if (ware !== undefined) ins.push({ ...gate, ware });
  };
  for (let lane = 0; lane < site.lanes.length; lane++) {
    if (!site.lanes[lane]) continue;
    const cell = laneCell(lane);
    const dir = laneDir(site.lanes[lane]!);
    const tier = laneTier(site.lanes[lane]!);
    const from = feeder(site, lane);
    const next = nextLane(site, lane);
    if (inside(cell)) {
      if (from.building && !inner.has(from.building)) {
        enter({ inner: cell, outer: neighbour(cell, opposite(from.side), site.width, site.height), dir: from.side as Dir, lane: -1, tier }, lane);
      }
      if (next >= 0 ? !inside(laneCell(next)) : houseAhead(lane) && !inner.has(houseAhead(lane))) {
        outs.push({ inner: cell, outer: ahead(lane), dir, lane: next, tier, ware: -1 });
      }
      continue;
    }
    if (next >= 0 ? inside(laneCell(next)) : inner.has(houseAhead(lane))) enter({ inner: ahead(lane), outer: cell, dir, lane, tier }, lane);
    if (from.building && inner.has(from.building)) {
      outs.push({ inner: neighbour(cell, opposite(from.side), site.width, site.height), outer: cell, dir: from.side as Dir, lane, tier, ware: -1 });
    }
  }
  return mixed ? 'mixed' : { ins, outs };
}

// ---------------------------------------------------------------- Kopie rechnen

const small = (kind: 'yard' | 'target'): BuildingType => ({ ...BUILDINGS[BUILDING[kind]]!, width: 1, height: 1 });

/** Die Kette allein auf einer kleinen Fläche: hinter jedem Eingang ein voller Werkhof, hinter jedem Ausgang ein Ziel. */
function trialSite(site: Site, area: FoldArea, ins: readonly Gate[], outs: readonly Gate[]): Site {
  const [width, height] = [area.width + 4, area.height + 4];
  const copy = createSite({ ...site.spec, blocked: [], streams: [], width, height, stockLimit: 1 }, Object.fromEntries(ins.map((g) => [g.ware, AMPLE])));
  const cellOf = (cell: CellKey): CellKey => ((Math.floor(cell / site.width) - area.y + 2) * width) + (cell % site.width) - area.x + 2;
  for (let y = 0; y < area.height; y++) {
    for (let x = 0; x < area.width; x++) {
      const cell = (area.y + y) * site.width + area.x + x;
      for (const layer of [0, 1]) copy.lanes[cellOf(cell) * 2 + layer] = site.lanes[cell * 2 + layer]!;
    }
  }
  if (site.heights) {
    copy.heights = new Int16Array(width * height);
    for (let y = 0; y < area.height; y++) {
      for (let x = 0; x < area.width; x++) {
        const cell = (area.y + y) * site.width + area.x + x;
        copy.heights[cellOf(cell)] = heightOf(site, cell);
      }
    }
  }
  /** Was außen am Eingang oder Ausgang steht, steht in der Kopie so hoch wie dort. */
  const lift = (cell: CellKey, outer: CellKey): void => {
    if (!copy.heights) return;
    const b = site.buildings.get(site.owner[outer]!);
    copy.heights[cell] = b ? levelOf(site, b.at, b.type) : heightOf(site, outer);
  };
  let next = Math.max(...area.buildings) + 1;
  const set = (b: BuildingNode): void => {
    for (const cell of footprint(copy, b.at, b.type)!) copy.owner[cell] = b.id;
    register(copy, b, 1);
  };
  const edge = (kind: 'yard' | 'target', at: CellKey, filter: number): void => {
    const b = createBuilding(copy, { id: next++, type: BUILDING[kind], at, recipe: -1, filter });
    b.type = small(kind);
    set(b);
  };
  for (const id of area.buildings) {
    const b = site.buildings.get(id)!;
    const twin = createBuilding(copy, { id, type: b.type.id, at: cellOf(b.at), recipe: b.recipe?.id ?? -1, filter: b.filter });
    // Gemessen wird mit voller Kraft. Reicht sie nicht, wird später das ganze Haus langsamer.
    twin.powered = b.powered;
    set(twin);
  }
  for (const g of ins) {
    const outer = cellOf(g.outer);
    lift(outer, g.outer);
    if (g.lane < 0) edge('yard', outer, g.ware);
    else {
      copy.lanes[outer * 2 + (g.lane & 1)] = site.lanes[g.lane]!;
      const behind = neighbour(outer, opposite(g.dir), width, height);
      lift(behind, g.outer);
      edge('yard', behind, g.ware);
    }
  }
  for (const g of outs) {
    const outer = cellOf(g.outer);
    lift(outer, g.outer);
    if (site.owner[g.inner]) {
      copy.lanes[outer * 2] = laneValue(g.dir, g.tier);
      const beyond = neighbour(outer, g.dir, width, height);
      lift(beyond, g.outer);
      edge('target', beyond, -1);
    } else edge('target', outer, -1);
  }
  rebuild(copy, copy.owner.keys(), new Set(), []);
  return copy;
}

const greatest = (a: number, b: number): number => (b === 0 ? a : greatest(b, a % b));

/** Rezept der Kette und ob es sich genau wiederholt hat. */
function measure(copy: Site): { inputs: Amount[]; outputs: Amount[]; ticks: Tick; exact: boolean } {
  interface Mark { tick: Tick; stock: number[]; delivered: number[] }
  const mark = (): Mark => ({ tick: copy.tick, stock: [...copy.stock], delivered: [...copy.delivered] });
  const stores = [...copy.buildings.values()].filter((b) => b.type.kind === 'store');
  let from: Mark | undefined;
  let middle = mark();
  for (let round = 0; round < ROUNDS && !from; round++) {
    const seen = new Map<string, Mark>();
    const end = copy.tick + LONGEST;
    let before = stores.map((b) => [...b.input]);
    while (!from && copy.tick < end) {
      advanceSite(copy, copy.tick + STEP);
      const { strands, machines } = siteImage(copy, []);
      const state = JSON.stringify([strands, machines.map(([id, remaining, turnIn, turnOut, , , , , input, output]) => [id, remaining, turnIn, turnOut, input, output])]);
      from = seen.get(state);
      if (!from) seen.set(state, mark());
      if (copy.tick === end - AVERAGE) {
        middle = mark();
        before = stores.map((b) => [...b.input]);
      }
    }
    // Ein Lager, das noch vollläuft, schluckt Zutaten, die später niemand mehr braucht: gleich füllen und neu messen.
    if (!from && round + 1 < ROUNDS) stores.forEach((b, i) => {
      const more = b.input.map((n, ware) => n - before[i]![ware]!);
      const most = more.indexOf(Math.max(...more));
      if (more.reduce((sum, n) => sum + n, 0) <= 0) return;
      b.input[most]! += b.type.capacity! - b.input.reduce((sum, n) => sum + n, 0);
      wake(copy, b);
    });
  }
  const { tick, stock, delivered } = from ?? middle;
  const inputs = stock.map((n, ware): Amount => [ware, n - copy.stock[ware]!]).filter(([, n]) => n > 0);
  const outputs = delivered.map((n, ware): Amount => [ware, copy.delivered[ware]! - n]).filter(([, n]) => n > 0);
  let ticks = copy.tick - tick;
  // Kürzen, soweit auch die Dauer ganz bleibt.
  const by = [...inputs, ...outputs].reduce((g, [, n]) => greatest(g, n), ticks);
  const shorter = (list: Amount[]): Amount[] => list.map(([ware, n]) => [ware, n / by]);
  ticks /= by;
  return { inputs: shorter(inputs), outputs: shorter(outputs), ticks, exact: from !== undefined };
}

// ---------------------------------------------------------------- Falten

export interface FoldPlan {
  edit: Edit;
  fold: Fold;
  /** Feld des Hauses. */
  at: CellKey;
  area: FoldArea;
  /** Der Zustand der Kette hat sich genau wiederholt, das Rezept ist kein Durchschnitt. */
  exact: boolean;
  /** So viele Bahnen am Rand führen noch nicht zum Haus. */
  open: number;
}

/** Rechnet die Kette im Rahmen durch und plant das Haus. Ändert nichts. */
export function planFold(site: Site, a: CellKey, b: CellKey): FoldPlan | FoldRefusal {
  const area = foldArea(site, a, b);
  if (typeof area === 'string') return area;
  const gates = gatesOf(site, area);
  if (typeof gates === 'string') return gates;
  const { ins, outs } = gates;
  if (ins.length === 0 || outs.length === 0) return 'idle';
  const { exact, ...recipe } = measure(trialSite(site, area, ins, outs));
  if (recipe.outputs.some(([ware]) => ins.some((g) => g.ware === ware))) return 'through';
  if (recipe.inputs.length === 0 || recipe.outputs.length === 0) return 'idle';
  if (recipe.inputs.length > FOLD_INPUTS) return 'inputs';
  if (recipe.outputs.length > FOLD_OUTPUTS) return 'outputs';

  const inArea = (cell: CellKey): CellKey => (Math.floor(cell / site.width) - area.y) * area.width + (cell % site.width) - area.x;
  const belts: [LaneKey, number][] = [];
  /** Erst alles weg, dann die neuen Bahnen: So bleibt keine Ware von innen auf dem Weg zum Haus liegen. */
  const cleared: [LaneKey, number][] = [];
  const items: LaneItem[] = [];
  const strands = new Set<Strand>();
  for (let y = 0; y < area.height; y++) {
    for (let x = 0; x < area.width; x++) {
      const cell = (area.y + y) * site.width + area.x + x;
      for (const lane of [cell * 2, cell * 2 + 1]) {
        if (!site.lanes[lane]) continue;
        belts.push([inArea(cell) * 2 + (lane & 1), site.lanes[lane]!]);
        cleared.push([lane, 0]);
        strands.add(site.laneStrand[lane]!);
      }
    }
  }
  const inner = new Set(cleared.map(([lane]) => lane));
  for (const s of strands) {
    for (const item of strandItems(site, s)) if (inner.has(item.lane)) items.push({ ...item, lane: inArea(laneCell(item.lane)) * 2 + (item.lane & 1) });
  }
  const nodes = area.buildings.map((id) => site.buildings.get(id)!);
  const driven = nodes.some((n) => n.powered);
  const buildings = nodes.map((n): PlacedBuilding =>
    ({ id: n.id, type: n.type.id, at: inArea(n.at), recipe: n.recipe?.id ?? -1, filter: n.filter, state: captureState(site, n) }));

  // Das Haus kommt dorthin, wo eine Werkstatt stand, die meisten Bahnen es erreichen und nötigenfalls Wasserkraft ankommt.
  const wanted = ins.filter((g) => recipe.inputs.some(([ware]) => ware === g.ware));
  // Zwei Produkte kämen auf jeder Bahn gemischt heraus. Führen mehrere hinaus, entscheidet der Mensch.
  const leaving = recipe.outputs.length === 1 || outs.length === 1 ? outs : [];
  let best: { at: CellKey; lanes: [LaneKey, number][]; score: number; done: number } | null = null;
  for (const n of nodes) {
    if (n.type.kind !== 'machine') continue;
    const { lanes, done } = connect(site, area, n.at, wanted, leaving);
    const score = (driven && touchesDrive(site, n) ? 1e9 : 0) + done * 1e5 - lanes.length;
    if (!best || score > best.score) best = { at: n.at, lanes, score, done };
  }
  const { at, lanes, done } = best!;
  const fold: Fold = {
    width: area.width, height: area.height, dx: (at % site.width) - area.x, dy: Math.floor(at / site.width) - area.y,
    belts, buildings, items, ...recipe, ...(driven ? { driven } : {}),
  };
  return {
    edit: {
      removeBuildings: area.buildings, lanes: [...cleared, ...lanes],
      addBuildings: [{ id: site.nextBuilding, type: BUILDING.folded, at, recipe: -1, filter: -1, fold }],
    },
    fold, at, area, exact, open: ins.length + outs.length - done,
  };
}

function touchesDrive(site: Site, b: BuildingNode): boolean {
  return b.powered && footprint(site, b.at, b.type)!.some((cell) => [0, 1, 2, 3].some((dir) => {
    const near = neighbour(cell, dir, site.width, site.height);
    const other = near < 0 ? undefined : site.buildings.get(site.owner[near]!);
    return other !== undefined && conducts(other.type.kind);
  }));
}

/** Führt die Bahnen vom Rand auf freien Feldern im Rahmen zum Haus auf `at`, je Bahn auf dem kürzesten Weg. */
function connect(site: Site, area: FoldArea, at: CellKey, ins: readonly Gate[], outs: readonly Gate[]): { lanes: [LaneKey, number][]; done: number } {
  const house = new Set(footprint(site, at, BUILDINGS[BUILDING.folded]!)!);
  const removed = new Set(area.buildings);
  const taken = new Set<CellKey>();
  const lanes: [LaneKey, number][] = [];
  const near = (cell: CellKey, dir: number): CellKey => neighbour(cell, dir, site.width, site.height);
  const free = (cell: CellKey): boolean => {
    const [x, y] = [(cell % site.width) - area.x, Math.floor(cell / site.width) - area.y];
    if (cell < 0 || x < 0 || y < 0 || x >= area.width || y >= area.height || taken.has(cell) || house.has(cell) || site.blocked[cell]) return false;
    return !site.owner[cell] || removed.has(site.owner[cell]!);
  };
  /** Schafft eine Bahn den Schritt vom einen Feld zum anderen? */
  const climbs = (from: CellKey, to: CellKey): boolean => canClimb(heightOf(site, from), heightOf(site, to));
  const door = (cell: CellKey): number =>
    (reaches(site, cell, { at, type: BUILDINGS[BUILDING.folded]! }) ? [0, 1, 2, 3].findIndex((dir) => house.has(near(cell, dir))) : -1);
  const gates = [...ins.map((g) => ({ g, out: false })), ...outs.map((g) => ({ g, out: true }))];
  const ends = new Set(gates.map(({ g }) => g.inner));
  let done = 0;
  for (const { g, out } of gates) {
    if (house.has(g.inner)) {
      // Ohne Bahn dazwischen reicht ein Gebäude dem anderen nichts weiter.
      if (g.lane >= 0) done++;
      continue;
    }
    if (!free(g.inner) || (g.lane >= 0 && !climbs(g.inner, g.outer))) continue;
    // Breitensuche vom Rand bis neben das Haus.
    const back = new Map<CellKey, CellKey>([[g.inner, -1]]);
    const queue = [g.inner];
    let end = -1;
    let side = 0;
    for (const cell of queue) {
      side = door(cell);
      if (side >= 0) {
        end = cell;
        break;
      }
      for (const dir of [0, 1, 2, 3]) {
        const next = near(cell, dir);
        if (back.has(next) || !free(next) || ends.has(next) || !climbs(cell, next)) continue;
        back.set(next, cell);
        queue.push(next);
      }
    }
    if (end < 0) continue;
    const path: CellKey[] = [];
    for (let cell = end; cell >= 0; cell = back.get(cell)!) path.push(cell);
    // `path` führt vom Haus zum Rand, hinaus also schon in Fahrtrichtung.
    if (!out) path.reverse();
    path.forEach((cell, i) => {
      const dir = i + 1 < path.length ? [0, 1, 2, 3].find((d) => near(cell, d) === path[i + 1])! : out ? g.dir : side;
      taken.add(cell);
      lanes.push([cell * 2, laneValue(dir as Dir, g.tier)]);
    });
    done++;
  }
  return { lanes, done };
}

// ---------------------------------------------------------------- Auseinanderfalten

/** Die Fläche, die das Innere eines gefalteten Hauses braucht, oder `null`, wenn sie über den Rand ragt. */
export function unfoldArea(plot: Plot, id: number): { x: number; y: number; width: number; height: number } | null {
  const b = plot.buildings.get(id);
  if (!b?.fold) return null;
  const { width, height, dx, dy } = b.fold;
  const [x, y] = [(b.at % plot.width) - dx, Math.floor(b.at / plot.width) - dy];
  return x < 0 || y < 0 || x + width > plot.width || y + height > plot.height ? null : { x, y, width, height };
}

/**
 * Stellt das Innere wieder her, samt ruhender Waren. Bahnen, die inzwischen auf der Fläche liegen, weichen; steht dort ein
 * anderes Gebäude im Weg, lehnt `checkEdit` die Änderung ab.
 */
export function unfoldEdit(plot: Plot, id: number): Edit | null {
  const area = unfoldArea(plot, id);
  if (!area) return null;
  const { fold } = plot.buildings.get(id)!;
  const cellAt = (cell: number): CellKey => (area.y + Math.floor(cell / area.width)) * plot.width + area.x + (cell % area.width);
  const laneAt = (lane: number): LaneKey => cellAt(laneCell(lane)) * 2 + (lane & 1);
  const lanes: [LaneKey, number][] = [];
  for (let cell = 0; cell < area.width * area.height; cell++) {
    for (const lane of [cell * 2, cell * 2 + 1]) if (plot.lanes[laneAt(lane)]) lanes.push([laneAt(lane), 0]);
  }
  for (const [lane, value] of fold!.belts) lanes.push([laneAt(lane), value]);
  // Mit den alten Nummern ist der Bau wieder derselbe. Steht schon eine Kopie da, gibt es neue.
  const same = fold!.buildings.every((b) => !plot.buildings.has(b.id));
  const ids = new Set(fold!.buildings.map((b) => b.id));
  return {
    removeBuildings: [id],
    lanes,
    addBuildings: fold!.buildings.map((b, i) => ({ ...b, id: same && ids.size === fold!.buildings.length ? b.id : plot.nextBuilding + i, at: cellAt(b.at) })),
    items: (fold!.items ?? []).map((item) => ({ ...item, lane: laneAt(item.lane) })),
  };
}
