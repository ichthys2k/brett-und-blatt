/**
 * Befehle und Rücknahme. Jeder Befehl gilt für einen Ort, ganz oder gar nicht, und wirkt ab dem
 * nächsten Takt. Er liefert eine Gegenänderung (`Edit`), die sich speichern und genauso anwenden
 * lässt. Was beim Abreißen herunterfällt, liegt danach im Bestand des Orts. Die Rücknahme legt es
 * von dort zurück auf die Bahn, soweit es noch da ist.
 */
import { BUILDING, BUILDINGS, RECIPES, WARES, defaultRecipe, emptyAmounts } from './catalog';
import { dig, linkDeposit, putBack } from './deposits';
import { costOf, emptyFold, foldRecipe, foldSteps, inputLimit, needOf, outputLimit, restingGoods, validFold } from './fold';
import type { Fold } from './fold';
import { laneCell, laneDir, laneOf, laneValue } from './grid';
import { heightOf, isLevel, steepCell, validHeight, withHeights } from './heights';
import { changeStock, machineStatus, updateStatus } from './step';
import { emptyGoods, wake } from './site';
import type { BuildingNode, Site } from './site';
import { footprint, rebuild } from './topology';
import type { LaneItem } from './topology';
import { updatePower } from './power';
import { armLines, loadable, specOf, validRoute, vehiclesOf } from './lines';
import { linkStops } from './stops';
import { openRoute } from './traffic';
import type { Amount, BeltCell, BuildingType, CellKey, LaneKey, RouteSpec, WareId } from './types';

export type Command =
  | { kind: 'belt'; cells: readonly BeltCell[] }
  | { kind: 'place'; type: number; at: CellKey; recipe?: number; filter?: WareId; herd?: number }
  /** Räumt die Felder: Bahnen beider Ebenen und jedes berührte Gebäude. */
  | { kind: 'remove'; cells: readonly CellKey[] }
  /** `filter: null` hebt die Wahl auf. */
  | { kind: 'configure'; id: number; recipe?: number; filter?: WareId | null; herd?: number }
  | { kind: 'route'; route: RouteSpec }
  | { kind: 'unroute'; id: number }
  /** Stellt eine Linie um (Fahrzeug, Anzahl, Laden). Was unterwegs ist, fährt zu Ende. */
  | { kind: 'reroute'; id: number; route: RouteSpec }
  /** Rücknahme oder Wiederholung. */
  | { kind: 'edit'; edit: Edit };

export type Refusal =
  /** Außerhalb der Fläche oder auf Wasser, Fels oder Weg. */
  | 'ground'
  | 'occupied'
  /** Eine Brücke muss die untere Bahn quer überspannen. */
  | 'bridge'
  /** Der Grund unter einem Gebäude ist nicht eben genug. */
  | 'uneven'
  /** Die Bahn ist von einem Feld zum nächsten zu steil. */
  | 'steep'
  | 'unknown'
  /** Zu wenig Baumaterial. */
  | 'material'
  /** Grenze des Orts erreicht. */
  | 'limit'
  | 'route'
  /** Der Befehl ändert nichts. */
  | 'nothing';

export type CommandResult = { ok: true; undo: Edit } | { ok: false; reason: Refusal };

/** Zustand eines Gebäudes, damit die Rücknahme ihn wiederherstellen kann. */
export interface BuildingState {
  input: Amount[];
  output: Amount[];
  /** Restzeit, -1 ohne laufende Arbeit. */
  remaining: number;
  turnIn: number;
  turnOut: number;
  counters: [total: number, worked: number, starved: number, blocked: number];
  /** Nur beim gefalteten Haus: Schritt des Rezepts. */
  step?: number;
}

export interface PlacedBuilding {
  id: number;
  type: number;
  at: CellKey;
  recipe: number;
  filter: number;
  /** Nur Farmen: Zahl der Tiere oder Ackerfelder. */
  herd?: number;
  state?: BuildingState;
  /** Nur beim gefalteten Haus: sein Innenleben. */
  fold?: Fold;
}

/** Änderung am Bau. Reines JSON. */
export interface Edit {
  lanes?: [lane: LaneKey, value: number][];
  /** Neue Höhe einzelner Felder in Zentimetern. Geht nur, wo danach nichts Altes mehr steht. */
  heights?: [cell: CellKey, cm: number][];
  items?: LaneItem[];
  removeBuildings?: number[];
  addBuildings?: PlacedBuilding[];
  configure?: { id: number; recipe: number; filter: number; herd?: number; state?: BuildingState }[];
  addRoutes?: (RouteSpec & { id: number })[];
  removeRoutes?: number[];
}

/** Gebäudenummern liegen je Feld in einem `Int32Array`. */
const MAX_ID = 2 ** 31 - 1;

const fail = (reason: Refusal): CommandResult => ({ ok: false, reason });
const isWare = (ware: number): boolean => WARES[ware] !== undefined;

export function applyCommand(site: Site, command: Command): CommandResult {
  switch (command.kind) {
    case 'belt': {
      const edit: Edit = { lanes: command.cells.map((c) => [laneOf(c), laneValue(c.dir, c.tier)]) };
      // Nur beim Legen: Eine Rücknahme (`edit`) stellt auch zwei Bahnen wieder her, die absichtlich getrennt an einer Kante enden.
      if (steepCell(site, command.cells) >= 0) return fail(checkEdit(site, edit) ?? 'steep');
      return applyEdit(site, edit);
    }
    case 'place': {
      const { type, at } = command;
      return applyEdit(site, {
        addBuildings: [{ id: site.nextBuilding, type, at, recipe: command.recipe ?? defaultRecipe(type), filter: command.filter ?? -1, ...(command.herd !== undefined ? { herd: command.herd } : {}) }],
      });
    }
    case 'remove': {
      const lanes: [LaneKey, number][] = [];
      const buildings = new Set<number>();
      for (const cell of command.cells) {
        for (const lane of [cell * 2, cell * 2 + 1]) if (site.lanes[lane]) lanes.push([lane, 0]);
        if (site.owner[cell]) buildings.add(site.owner[cell]!);
      }
      return applyEdit(site, { lanes, removeBuildings: [...buildings] });
    }
    case 'configure': {
      const b = site.buildings.get(command.id);
      if (!b) return fail('unknown');
      const recipe = command.recipe ?? b.recipe?.id ?? -1;
      // Bei einem Wechsel des Rezepts bleibt die Zahl, soweit sie passt.
      const herd = command.herd ?? Math.min(b.herd, RECIPES[recipe]?.herd ?? 0);
      return applyEdit(site, {
        configure: [{ id: b.id, recipe, filter: command.filter === null ? -1 : (command.filter ?? b.filter), ...(herd !== 0 ? { herd } : {}) }],
      });
    }
    case 'route':
      if (!loadable(site, command.route)) return fail('route');
      return applyEdit(site, { addRoutes: [{ ...command.route, id: site.nextRoute }] });
    case 'reroute':
      if (!loadable(site, command.route)) return fail('route');
      return applyEdit(site, { removeRoutes: [command.id], addRoutes: [{ ...command.route, id: command.id }] });
    case 'unroute':
      return applyEdit(site, { removeRoutes: [command.id] });
    case 'edit':
      return applyEdit(site, command.edit);
  }
}

// ---------------------------------------------------------------- Prüfen

export const validHerd = (recipe: number, herd: number): boolean =>
  Number.isInteger(herd) && herd >= 0 && herd <= (RECIPES[recipe]?.herd ?? 0);

export const validSetup = (type: BuildingType, recipe: number, filter: number, fold?: Fold | null): boolean =>
  (type.id === BUILDING.folded ? recipe === -1 && validFold(fold) : !fold && (type.kind === 'machine' ? RECIPES[recipe]?.building === type.id : recipe === -1))
  && (filter === -1 || (isWare(filter) && type.kind !== 'machine' && type.kind !== 'router' && type.kind !== 'tip' && type.kind !== 'scoop'));

/** Was die Prüfung vom Ort braucht: der Bau und seine Grenzen, ohne Stränge und Waren. */
export type Plot = Pick<Site, 'spec' | 'id' | 'width' | 'height' | 'blocked' | 'heights' | 'lanes' | 'owner' | 'belts' | 'machines' | 'stock' | 'nextBuilding' | 'routes'>
  & { buildings: ReadonlyMap<number, Pick<BuildingNode, 'id' | 'type' | 'at' | 'recipe'> & { fold?: Fold | null; herd?: number; filter?: number }> };

/** Warum sich die Änderung nicht anwenden lässt, `null`, wenn sie passt. */
export function checkEdit(site: Plot, edit: Edit): Refusal | null {
  const cellCount = site.width * site.height;
  const removed = new Set(edit.removeBuildings);
  for (const id of removed) if (!site.buildings.has(id)) return 'unknown';

  const lanes = new Map<LaneKey, number>();
  let belts = site.belts;
  for (const [lane, value] of edit.lanes ?? []) {
    if (!Number.isInteger(lane) || lane < 0 || lane >= cellCount * 2) return 'ground';
    if (!Number.isInteger(value) || value < 0 || value > 8) return 'unknown';
    if (value && site.blocked[laneCell(lane)]) return 'ground';
    belts += (value ? 1 : 0) - ((lanes.get(lane) ?? site.lanes[lane]!) ? 1 : 0);
    lanes.set(lane, value);
  }
  if (belts > site.belts && belts > site.spec.maxBelts) return 'limit';
  const laneAt = (lane: LaneKey): number => lanes.get(lane) ?? site.lanes[lane]!;

  const changes = edit.heights ?? [];
  for (const [cell, cm] of changes) {
    if (!Number.isInteger(cell) || cell < 0 || cell >= cellCount || !validHeight(cm)) return 'ground';
    // Gebautes hält den Boden fest: Wer darunter graben will, reißt es im selben Zug ab.
    const owner = site.owner[cell]!;
    if (owner && !removed.has(owner)) return 'occupied';
    for (const lane of [cell * 2, cell * 2 + 1]) if (site.lanes[lane] && laneAt(lane)) return 'occupied';
  }
  const relief = changes.length > 0 ? { width: site.width, height: site.height, heights: withHeights(site, changes) } : site;

  // Gebäude
  const cost = emptyGoods();
  const refund = emptyGoods();
  const perType = new Map<number, number>();
  let machines = site.machines;
  for (const id of removed) {
    const { type, fold } = site.buildings.get(id)!;
    if (type.kind === 'machine') machines--;
    perType.set(type.id, (perType.get(type.id) ?? 0) - 1);
    if (site.spec.charged) for (const [ware, n] of costOf(type, fold)) refund[ware]! += n;
  }
  const taken = new Set<CellKey>();
  const ids = new Set<number>();
  for (const b of edit.addBuildings ?? []) {
    const type = BUILDINGS[b.type];
    if (!type || !validSetup(type, b.recipe, b.filter, b.fold) || !validHerd(b.recipe, b.herd ?? 0) || !Number.isInteger(b.at) || !Number.isInteger(b.id) || b.id < 1 || b.id > MAX_ID) return 'unknown';
    if ((site.buildings.has(b.id) && !removed.has(b.id)) || ids.has(b.id)) return 'occupied';
    ids.add(b.id);
    const cells = footprint(site, b.at, type);
    if (!cells || cells.some((cell) => site.blocked[cell])) return 'ground';
    for (const cell of cells) {
      const owner = site.owner[cell]!;
      if ((owner && !removed.has(owner)) || taken.has(cell) || laneAt(cell * 2) || laneAt(cell * 2 + 1)) return 'occupied';
      taken.add(cell);
    }
    if (!isLevel(relief, b.at, type)) return 'uneven';
    if (type.kind === 'machine') machines++;
    perType.set(type.id, (perType.get(type.id) ?? 0) + 1);
    if (site.spec.charged) for (const [ware, n] of costOf(type, b.fold)) cost[ware]! += n;
  }
  if (machines > site.machines && machines > site.spec.maxMachines) return 'limit';
  for (const [id, more] of perType) {
    const max = BUILDINGS[id]!.maxPerSite;
    if (max === undefined || more <= 0) continue;
    let count = more;
    for (const b of site.buildings.values()) if (b.type.id === id) count++;
    if (count > max) return 'limit';
  }
  if (cost.some((n, ware) => n > 0 && site.stock[ware]! + refund[ware]! < n)) return 'material';

  for (const [lane, value] of lanes) {
    const cell = laneCell(lane);
    const owner = site.owner[cell]!;
    if (value && owner && !removed.has(owner)) return 'occupied';
    const ground = laneAt(cell * 2);
    const bridge = laneAt(cell * 2 + 1);
    if (ground && bridge && laneDir(ground) % 2 === laneDir(bridge) % 2) return 'bridge';
  }

  for (const c of edit.configure ?? []) {
    const b = site.buildings.get(c.id);
    if (!b || removed.has(c.id) || !validSetup(b.type, c.recipe, c.filter, b.fold) || !validHerd(c.recipe, c.herd ?? 0)) return 'unknown';
  }
  if (new Set(edit.removeRoutes).size !== (edit.removeRoutes?.length ?? 0)) return 'unknown';
  for (const id of edit.removeRoutes ?? []) {
    const route = site.routes.get(id);
    if (!route || route.closed) return 'unknown';
  }
  const closing = new Set(edit.removeRoutes);
  const added = new Set<number>();
  for (const route of edit.addRoutes ?? []) {
    const known = site.routes.get(route.id);
    if (!Number.isInteger(route.id) || route.id < 1 || route.id > MAX_ID || added.has(route.id)) return 'route';
    added.add(route.id);
    if (!validRoute(site, route) || (known && !known.closed && !closing.has(route.id))) return 'route';
  }
  return null;
}

// ---------------------------------------------------------------- Anwenden

/** Prüft die Änderung ganz, bevor sie etwas anfasst. */
export function applyEdit(site: Site, edit: Edit): CommandResult {
  const reason = checkEdit(site, edit);
  if (reason) return fail(reason);

  const undo: Required<Edit> = {
    lanes: [], heights: [], items: [], removeBuildings: [], addBuildings: [], configure: [], addRoutes: [], removeRoutes: [],
  };
  const dirty = new Set<CellKey>();

  for (const id of edit.removeBuildings ?? []) {
    const b = site.buildings.get(id)!;
    undo.addBuildings.push({ ...describe(b), state: captureState(site, b) });
    dropGoods(site, b);
    pay(site, b, 1);
    for (const cell of footprint(site, b.at, b.type)!) {
      site.owner[cell] = 0;
      dirty.add(cell);
    }
    register(site, b, -1);
    b.dead = true;
  }

  const cleared = new Set<LaneKey>();
  for (const [lane, value] of edit.lanes ?? []) {
    const old = site.lanes[lane]!;
    if (old === value) continue;
    undo.lanes.push([lane, old]);
    if (old && (!value || laneDir(old) !== laneDir(value))) cleared.add(lane);
    site.belts += (value ? 1 : 0) - (old ? 1 : 0);
    site.lanes[lane] = value;
    dirty.add(laneCell(lane));
  }
  // Spuren stehen in umgekehrter Reihenfolge, falls eine doppelt vorkam.
  undo.lanes.reverse();

  const lowered = new Map(edit.heights);
  for (const [cell, cm] of lowered) if (heightOf(site, cell) !== cm) undo.heights.push([cell, heightOf(site, cell)]);
  // Unter bestehenden Bahnen und Gebäuden ändert sich nichts, neu Gebautes steht ohnehin in `dirty`.
  if (undo.heights.length > 0) site.heights = withHeights(site, [...lowered]);

  for (const placed of edit.addBuildings ?? []) {
    const type = BUILDINGS[placed.type]!;
    const b = createBuilding(site, placed);
    for (const cell of footprint(site, b.at, type)!) {
      site.owner[cell] = b.id;
      dirty.add(cell);
    }
    register(site, b, 1);
    pay(site, b, -1);
    undo.removeBuildings.push(b.id);
  }

  const inject: LaneItem[] = [];
  for (const item of edit.items ?? []) {
    if (!site.lanes[item.lane] || !isWare(item.ware) || site.stock[item.ware]! <= 0) continue;
    changeStock(site, item.ware, -1);
    dirty.add(laneCell(item.lane));
    inject.push({ lane: item.lane, ware: item.ware, offset: Math.max(0, Math.floor(item.offset) || 0) });
  }
  if (dirty.size > 0) {
    undo.items = rebuild(site, dirty, cleared, inject);
    for (const item of undo.items) changeStock(site, item.ware, 1);
  }
  // Auch ein Hügel in der Nähe kann einem Windrad den Wind nehmen.
  if (dirty.size > 0 || undo.heights.length > 0) updatePower(site);
  // Vor dem Wiederherstellen, damit neue Nachbarn die Halteplätze kennen.
  if ((edit.removeBuildings?.length ?? 0) > 0 || (edit.addBuildings?.length ?? 0) > 0) linkStops(site);
  for (const placed of edit.addBuildings ?? []) {
    const b = site.buildings.get(placed.id)!;
    if (b.fold) claimResting(site, b);
    if (placed.state) restoreState(site, b, placed.state);
  }

  for (const change of edit.configure ?? []) {
    const b = site.buildings.get(change.id)!;
    const recipe = b.recipe?.id ?? -1;
    const herd = change.herd ?? 0;
    if (recipe === change.recipe && b.filter === change.filter && b.herd === herd) continue;
    const old = { id: b.id, recipe, filter: b.filter, ...(b.herd ? { herd: b.herd } : {}) };
    if (recipe === change.recipe) undo.configure.push(old);
    else {
      undo.configure.push({ ...old, state: captureState(site, b) });
      dropGoods(site, b);
      b[b.status] += site.tick - b.since;
      b.since = site.tick;
      setRecipe(b, change.recipe);
      b.herd = herd;
      linkDeposit(site, b);
      if (change.state) restoreState(site, b, change.state);
      else b.status = machineStatus(b);
    }
    b.filter = change.filter;
    if (b.herd !== herd) {
      // Die laufende Arbeit geht im alten Takt zu Ende.
      b.herd = herd;
      updateStatus(site, b);
    }
    wake(site, b);
  }

  for (const id of edit.removeRoutes ?? []) {
    const route = site.routes.get(id)!;
    undo.addRoutes.push({ id, ...specOf(route) });
    if (route.docked === vehiclesOf(route)) site.routes.delete(id);
    else route.closed = true;
  }
  for (const spec of edit.addRoutes ?? []) {
    const known = site.routes.get(spec.id);
    // Züge der abgerissenen Verbindung sind noch unterwegs: Sie zählen zur neuen.
    if (known) {
      const fresh = openRoute(spec.id, spec);
      site.routes.set(spec.id, { ...fresh, docked: known.docked + vehiclesOf(fresh) - vehiclesOf(known), lastDepart: known.lastDepart, round: sameRide(fresh, known) ? known.round : 0 });
    } else site.routes.set(spec.id, openRoute(spec.id, spec));
    site.nextRoute = Math.max(site.nextRoute, spec.id + 1);
    undo.removeRoutes.push(spec.id);
    site.routes = new Map([...site.routes].sort(([a], [b]) => a - b));
  }
  armLines(site);

  const filled = Object.fromEntries(Object.entries(undo).filter(([, list]) => list.length > 0)) as Edit;
  return Object.keys(filled).length > 0 ? { ok: true, undo: filled } : fail('nothing');
}

/** Die Dauer des letzten Umlaufs gilt nur, solange sich an der Fahrt nichts ändert. */
const sameRide = (a: RouteSpec, b: RouteSpec): boolean =>
  vehiclesOf(a) === 1 && vehiclesOf(b) === 1 && a.travelTicks === b.travelTicks && a.backTicks === b.backTicks;

export const describe = (b: BuildingNode): PlacedBuilding =>
  ({ id: b.id, type: b.type.id, at: b.at, recipe: b.recipe?.id ?? -1, filter: b.filter, ...(b.herd ? { herd: b.herd } : {}), ...(b.fold ? { fold: b.fold } : {}) });

/** Legt das Gebäude an, noch ohne es auf die Fläche zu setzen. */
export function createBuilding(site: Site, placed: PlacedBuilding): BuildingNode {
  const b: BuildingNode = {
    key: placed.id, id: placed.id, kind: 'building', type: BUILDINGS[placed.type]!, at: placed.at, recipe: null,
    filter: placed.filter, ins: [], outs: [], queued: false, round: 0, dead: false,
    input: [], output: [], busyUntil: -1, turnIn: 0, turnOut: 0,
    total: 0, worked: 0, starved: 0, blocked: 0, status: 'starved', since: site.tick, powered: false, net: null, points: 0, flow: 0, mines: false, deposit: null, herd: placed.herd ?? 0, fold: placed.fold ?? null, step: 0, near: [], went: -1, alarm: -1,
  };
  setRecipe(b, placed.recipe);
  if (b.recipe) b.status = machineStatus(b);
  return b;
}

function setRecipe(b: BuildingNode, recipe: number): void {
  b.recipe = b.fold ? foldRecipe(b.fold) : (RECIPES[recipe] ?? null);
  b.input = b.type.kind === 'store' ? emptyGoods() : emptyAmounts(b.recipe?.inputs);
  b.output = emptyAmounts(b.recipe?.outputs);
  b.busyUntil = -1;
  // Schritt bzw. Zähler für den Abraum beginnen neu.
  b.step = 0;
}

/** Trägt ein Gebäude beim Ort ein oder aus. */
export function register(site: Site, b: BuildingNode, by: 1 | -1): void {
  if (b.type.kind === 'machine') site.machines += by;
  if (by === 1) {
    site.buildings.set(b.id, b);
    site.nextBuilding = Math.max(site.nextBuilding, b.id + 1);
    if (b.type.kind === 'yard') site.yards.push(b);
    linkDeposit(site, b);
    if (b.mines) b.status = machineStatus(b);
    wake(site, b);
  } else {
    site.buildings.delete(b.id);
    site.yards = site.yards.filter((other) => other !== b);
    site.stops = site.stops.filter((other) => other !== b);
  }
}

function pay(site: Site, b: BuildingNode, sign: 1 | -1): void {
  if (site.spec.charged) for (const [ware, n] of costOf(b.type, b.fold)) changeStock(site, ware, sign * n);
}

/** Waren in einem Gebäude. Halbfertiges zählt als seine Zutaten. */
function goodsIn(b: BuildingNode, input: readonly number[], output: readonly number[], busy: boolean): number[] {
  const goods = emptyGoods();
  if (b.type.kind === 'store') input.forEach((n, ware) => (goods[ware]! += n));
  b.recipe?.inputs.forEach(([ware, n], i) => (goods[ware]! += input[i]! + (busy ? (b.fold ? needOf(b, i) : n) : 0)));
  b.recipe?.outputs.forEach(([ware], i) => (goods[ware]! += output[i]!));
  return goods;
}

function dropGoods(site: Site, b: BuildingNode): void {
  goodsIn(b, b.input, b.output, b.busyUntil >= 0).forEach((n, ware) => n > 0 && changeStock(site, ware, n));
  if (b.busyUntil >= 0) b.recipe!.inputs.forEach(([ware], i) => (site.consumed[ware]! -= needOf(b, i)));
  if (b.busyUntil >= 0) putBack(site, b);
  if (b.fold) for (const [ware, n] of restingGoods(b.fold)) changeStock(site, ware, n);
}

/** Legt die ruhenden Waren aus dem Bestand ins gefaltete Haus. Fehlt eine, bleiben alle im Bestand. */
function claimResting(site: Site, b: BuildingNode): void {
  const goods = emptyGoods();
  for (const [ware, n] of restingGoods(b.fold!)) goods[ware]! += n;
  if (goods.every((n, ware) => n >= 0 && (n === 0 || n <= site.stock[ware]!))) goods.forEach((n, ware) => n > 0 && changeStock(site, ware, -n));
  else b.fold = emptyFold(b.fold!);
}

export function captureState(site: Site, b: BuildingNode): BuildingState {
  const now = (status: BuildingNode['status']): number => b[status] + (b.recipe && b.status === status ? site.tick - b.since : 0);
  const amounts = (list: number[], wares?: readonly Amount[]): Amount[] =>
    list.map((n, i) => [wares ? wares[i]![0] : i, n] as const).filter(([, n]) => n > 0);
  return {
    input: amounts(b.input, b.recipe?.inputs), output: amounts(b.output, b.recipe?.outputs),
    remaining: b.busyUntil < 0 ? -1 : b.busyUntil - site.tick, turnIn: b.turnIn, turnOut: b.turnOut,
    counters: [b.total, now('worked'), now('starved'), now('blocked')],
    ...(hasStep(b) ? { step: b.step } : {}),
  };
}

/** Holt die Waren aus dem Bestand zurück ins Gebäude. Fehlt etwas, bleibt es leer. */
function restoreState(site: Site, b: BuildingNode, state: BuildingState): void {
  [b.total, b.worked, b.starved, b.blocked] = state.counters;
  b.turnIn = state.turnIn;
  b.turnOut = state.turnOut;
  if (validStep(b, state.step)) b.step = state.step!;
  const pick = (list: readonly Amount[], wares: readonly Amount[]): number[] =>
    wares.map(([ware]) => list.find(([w]) => w === ware)?.[1] ?? 0);
  const input = pick(state.input, b.type.kind === 'store' ? WARES.map((w) => [w.id, 0] as const) : (b.recipe?.inputs ?? []));
  const output = pick(state.output, b.recipe?.outputs ?? []);
  const busy = b.recipe !== null && state.remaining > 0;
  const goods = goodsIn(b, input, output, busy);
  if (goods.every((n, ware) => n >= 0 && n <= Math.max(0, site.stock[ware]!)) && fits(b, input, output, state.remaining) && (!busy || dig(site, b))) {
    goods.forEach((n, ware) => n > 0 && changeStock(site, ware, -n));
    b.input = input;
    b.output = output;
    if (busy) {
      b.busyUntil = site.tick + state.remaining;
      b.recipe!.inputs.forEach(([ware], i) => (site.consumed[ware]! += needOf(b, i)));
      site.clock.add(site.tick, b.busyUntil, b);
    }
  }
  if (b.recipe) updateStatus(site, b);
  wake(site, b);
}

/** Wird `step` gesichert? Beim gefalteten Haus, beim Halteplatz und bei Quellen mit Abraum. */
export const hasStep = (b: BuildingNode): boolean => Boolean(b.fold || b.type.reach || b.recipe?.spoil);

/** Gibt es diesen Schritt im Rezept (gefaltetes Haus, Abraum), oder ist es der Merker eines Halteplatzes? */
export const validStep = (b: BuildingNode, step: unknown): boolean => {
  if (!Number.isInteger(step) || (step as number) < 0) return false;
  if (b.fold) return (step as number) < foldSteps(b.recipe!);
  return b.recipe?.spoil ? (step as number) < b.recipe.spoil : b.type.reach !== undefined;
};

/** Hält der Zustand die Grenzen des Gebäudes ein? */
export function fits(b: BuildingNode, input: readonly number[], output: readonly number[], remaining: number): boolean {
  if (![...input, ...output].every((n) => Number.isInteger(n) && n >= 0) || !Number.isInteger(remaining)) return false;
  if (b.type.kind === 'store') return input.reduce((sum, n) => sum + n, 0) <= b.type.capacity!;
  if (!b.recipe) return input.length === 0 && output.length === 0;
  // Ein großes Gerät arbeitet bei wenig Kraft beliebig langsam.
  return (b.type.heavy || remaining <= (b.fold ? 2 : 1) * b.recipe.ticks)
    && b.recipe.inputs.every((_, i) => input[i]! <= inputLimit(b, i)) && b.recipe.outputs.every((_, i) => output[i]! <= outputLimit(b, i));
}
