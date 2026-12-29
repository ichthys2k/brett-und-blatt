/**
 * Abbild eines Orts als reine Zahlenlisten in fester Ordnung. Speichern, Fingerabdruck und die
 * Vergleichsrechnung der Tests nutzen dasselbe Abbild. Laufzeiten stehen relativ zum Takt des Orts
 * und werden gekappt, sobald sie nichts mehr bewirken. Gleiche Zustände ergeben so gleiche Zahlen.
 */
import { BUILDINGS, WARES } from './catalog';
import { captureState, createBuilding, describe, fits, hasStep, register, validSetup, validStep, validHerd } from './commands';
import { depositRows, putDeposit } from './deposits';
import type { DepositRow } from './deposits';
import type { Fold } from './fold';
import { validHeight } from './heights';
import { createSite, slotOf, wake } from './site';
import type { Route, Site, Strand } from './site';
import { armStrand, machineStatus } from './step';
import { footprint, rebuild } from './topology';
import { updatePower } from './power';
import { MAX_VEHICLES, armLines, specOf, validRoute, vehiclesOf } from './lines';
import { linkStops } from './stops';
import { openRoute, receive } from './traffic';
import type { RouteSpec, SiteSpec, TrainMessage } from './types';

/** `[Kennung, Art, Feld, Rezept, Ware]`, -1 = ohne. Beim gefalteten Haus folgt sein Innenleben, bei Farmen die Zahl der Tiere oder Felder. */
export type BuildingRow = [id: number, type: number, at: number, recipe: number, filter: number, extra?: Fold | number];
/** `[erstes Feld, Takte seit dem letzten Austritt, Ware, Alter, Ware, Alter, …]`, vorn beginnend. */
export type StrandRow = number[];
export type MachineRow = [
  id: number, remaining: number, turnIn: number, turnOut: number,
  total: number, worked: number, starved: number, blocked: number,
  /** Abwechselnd Ware und Menge. */
  input: number[], output: number[],
  /** Beim gefalteten Haus der Schritt des Rezepts, beim Halteplatz die zuletzt bediente Werkstatt, mit Abraum der Zähler (0 bis 3). */
  step?: number,
];
export type RouteRow = [
  id: number, to: number, ware: number, capacity: number, travelTicks: number,
  closed: number, docked: number, lastDepart: number, round: number,
  /** Nur bei Linien mit Angaben, die eine einfache Verbindung nicht hat. */
  line?: LineRow,
];
/** `[Fahrzeuge, Rückfahrt, „was da ist“, Start-Lager, Ziel-Lager, Fahrzeugart]`, 0 = ohne, Lager und Art um eins erhöht bzw. ab 1. */
export type LineRow = [vehicles: number, back: number, partial: number, from: number, stop: number, vehicle: number];

/** Was gebaut wurde. */
export interface BuildImage {
  /** Spur und Wert, nach Spur geordnet. */
  belts: [lane: number, value: number][];
  buildings: BuildingRow[];
  /** Höhe je Feld in Zentimetern. Fehlt auf ebenem Grund. */
  heights?: Int16Array;
}
/** Der laufende Zustand auf der Fläche. */
export interface RunImage {
  strands: StrandRow[];
  machines: MachineRow[];
}
export interface TrafficImage {
  routes: RouteRow[];
  waiting: TrainMessage[];
  inbox: TrainMessage[];
}
export interface SiteImage extends BuildImage, RunImage, TrafficImage {
  tick: number;
  nextBuilding: number;
  nextRoute: number;
  stock: number[];
  delivered: number[];
  produced: number[];
  consumed: number[];
  /** Fehlt an Orten ohne Vorkommen. */
  deposits?: DepositRow[];
}

function beltRows(site: Site): [number, number][] {
  const belts: [number, number][] = [];
  site.lanes.forEach((value, lane) => value && belts.push([lane, value]));
  return belts;
}

/** `belts`: schon bekannte Bahnen, spart den Gang über die ganze Fläche. */
export function siteImage(site: Site, belts = beltRows(site)): SiteImage {
  const buildings = [...site.buildings.values()].sort((a, b) => a.id - b.id);
  return {
    tick: site.tick, nextBuilding: site.nextBuilding, nextRoute: site.nextRoute,
    stock: [...site.stock], delivered: [...site.delivered], produced: [...site.produced], consumed: [...site.consumed],
    belts,
    ...(site.heights ? { heights: site.heights } : {}),
    ...(site.deposits.size > 0 ? { deposits: depositRows(site) } : {}),
    buildings: buildings.map((b) => {
      const { id, type, at, recipe, filter, fold, herd } = describe(b);
      const extra = fold ?? herd;
      return extra === undefined ? [id, type, at, recipe, filter] : [id, type, at, recipe, filter, extra];
    }),
    strands: [...site.strands.values()].sort((a, b) => a.first - b.first).map((s) => strandRow(site, s))
      .filter((row) => row.length > 2 || row[1]! >= 0),
    machines: buildings.map((b) => {
      const s = captureState(site, b);
      return [b.id, s.remaining, s.turnIn, s.turnOut, ...s.counters, s.input.flat(), s.output.flat(), ...(hasStep(b) ? [b.step] : [])] as MachineRow;
    }),
    routes: [...site.routes.values()].map(routeRow),
    waiting: site.waiting.map((m) => ({ ...m })),
    inbox: site.inbox.map((m) => ({ ...m })),
  };
}

function routeRow(r: Route): RouteRow {
  const row: RouteRow = [r.id, r.to, r.ware, r.capacity, r.travelTicks, Number(r.closed), r.docked, r.lastDepart, r.round];
  const line: LineRow = [r.vehicles ?? 0, r.backTicks ?? 0, Number(r.partial ?? false), r.from ?? 0, r.stop ?? 0, r.vehicle ?? 0];
  if (line.some((n) => n !== 0)) row.push(line);
  return row;
}

const specFromRow = ([, to, ware, capacity, travelTicks, , , , , line]: RouteRow): RouteSpec => {
  const [vehicles, backTicks, partial, from, stop, vehicle] = line ?? [0, 0, 0, 0, 0, 0];
  return specOf({
    to, ware, capacity, travelTicks,
    ...(vehicles ? { vehicles } : {}), ...(backTicks ? { backTicks } : {}), ...(partial ? { partial: true as const } : {}),
    ...(from ? { from } : {}), ...(stop ? { stop } : {}), ...(vehicle ? { vehicle } : {}),
  });
};

function strandRow(site: Site, s: Strand): StrandRow {
  const rested = site.tick - s.lastOut;
  // -1: Der letzte Austritt wirkt nicht mehr nach.
  const row = [s.first, rested >= s.ticksPerCell ? -1 : rested];
  for (let j = 0; j < s.count; j++) {
    const slot = slotOf(s, j);
    row.push(s.ware[slot]!, Math.min(site.tick - s.entered[slot]!, s.lanes.length * s.ticksPerCell));
  }
  return row;
}

/**
 * Baut einen Ort aus seinem Abbild. Passt der Bau nicht zur Fläche, ist das Ergebnis `null`.
 * Passt nur der laufende Zustand nicht, beginnt der Ort mit leeren Bahnen und `runLost` ist gesetzt.
 */
export function siteFromImage(spec: SiteSpec, image: SiteImage): { site: Site; runLost: boolean } | null {
  const site = buildSite(spec, image);
  if (!site) return null;
  if (fillRun(site, image)) return { site, runLost: false };
  return { site: buildSite(spec, image)!, runLost: true };
}

const isCount = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0;

function buildSite(spec: SiteSpec, image: SiteImage): Site | null {
  const goods = [image.stock, image.delivered, image.produced, image.consumed];
  if (!isCount(image.tick) || goods.some((list) => !Array.isArray(list) || !list.every(Number.isInteger))) return null;
  const { heights = null } = image;
  if (heights && (heights.length !== spec.width * spec.height || !heights.every(validHeight))) return null;
  const site = createSite(spec, {}, image.tick, heights);
  // Neue Waren im Katalog kommen hinten dazu.
  const fill = (list: number[]): number[] => WARES.map((_, i) => list[i] ?? 0);
  site.stock = fill(image.stock);
  site.delivered = fill(image.delivered);
  site.produced = fill(image.produced);
  site.consumed = fill(image.consumed);
  for (const [id, ware, amount, limit, grow, mined, area, rest] of image.deposits ?? []) {
    if (site.deposits.has(id) || !putDeposit(site, { id, ware, amount, limit, grow, rest, cells: area }, mined)) return null;
  }
  const cells = new Set<number>();
  const built = new Set<number>();
  for (const [lane, value] of image.belts) {
    const cell = lane >> 1;
    if (!isCount(lane) || lane >= site.lanes.length || !isCount(value) || value < 1 || value > 8 || site.blocked[cell]) return null;
    site.lanes[lane] = value;
    site.belts++;
    cells.add(cell);
  }
  for (const [id, type, at, recipe, filter, extra] of image.buildings) {
    const fold = typeof extra === 'object' ? extra : undefined;
    const herd = typeof extra === 'number' ? extra : 0;
    if (!validHerd(recipe, herd)) return null;
    const kind = BUILDINGS[type];
    const area = kind && isCount(at) ? footprint(site, at, kind) : null;
    if (!kind || !isCount(id) || id < 1 || site.buildings.has(id) || !area) return null;
    if (kind.kind === 'machine' && !validSetup(kind, recipe, -1, fold)) return null;
    if (area.some((cell) => site.blocked[cell] || site.owner[cell] || cells.has(cell))) return null;
    for (const cell of area) {
      site.owner[cell] = id;
      built.add(cell);
    }
    register(site, createBuilding(site, { id, type, at, recipe, filter, ...(herd ? { herd } : {}), ...(fold ? { fold } : {}) }), 1);
  }
  site.nextBuilding = Math.max(site.nextBuilding, image.nextBuilding);
  for (const cell of built) cells.add(cell);
  rebuild(site, cells, new Set(), []);
  updatePower(site);
  site.nextRoute = Math.max(1, image.nextRoute);
  linkStops(site);
  for (const row of image.routes) {
    const [id, , , , , closed, docked, lastDepart, round] = row;
    const route = openRoute(id, specFromRow(row));
    if (!validRoute(site, route) || ![docked, lastDepart, round].every(Number.isInteger)) return null;
    // Beschädigte Zahlen werden auf das Mögliche gekappt: Sonst gäbe es zusätzliche oder ewig stehende Wagen.
    site.routes.set(id, {
      ...route, closed: closed === 1, docked: Math.min(vehiclesOf(route), Math.max(-MAX_VEHICLES, docked)),
      lastDepart: Math.min(site.tick, Math.max(0, lastDepart)), round: Math.max(0, round),
    });
  }
  site.waiting = image.waiting.map((m) => ({ ...m }));
  for (const message of image.inbox) {
    if (message.arrive <= site.tick) return null;
    receive(site, { ...message });
  }
  armLines(site);
  return site;
}

function fillRun(site: Site, image: RunImage): boolean {
  for (const [first, rested, ...goods] of image.strands) {
    const s = site.strands.get(first!);
    const count = goods.length / 2;
    if (!s || !Number.isInteger(count) || count > s.lanes.length || !Number.isInteger(rested)) return false;
    let previous = Infinity;
    for (let j = 0; j < count; j++) {
      const ware = goods[2 * j]!;
      const age = goods[2 * j + 1]!;
      if (!WARES[ware] || !isCount(age) || age > previous) return false;
      previous = age;
      s.ware[j] = ware;
      s.entered[j] = site.tick - age;
    }
    s.head = 0;
    s.count = count;
    s.lastOut = site.tick - (rested! < 0 ? s.ticksPerCell : rested!);
    if (s.loop) s.loop.free -= count;
    armStrand(site, s);
  }
  if (image.machines.length !== site.buildings.size) return false;
  for (const [id, remaining, turnIn, turnOut, total, worked, starved, blocked, input, output, step] of image.machines) {
    const b = site.buildings.get(id);
    if (!b) return false;
    const fill = (list: number[], wares: readonly (readonly [number, number])[] | null, target: number[]): boolean => {
      for (let i = 0; i < list.length; i += 2) {
        const place = wares ? wares.findIndex(([ware]) => ware === list[i]) : list[i]!;
        if (target[place] === undefined) return false;
        target[place] = list[i + 1]!;
      }
      return true;
    };
    if (!fill(input, b.recipe?.inputs ?? null, b.input) || !fill(output, b.recipe?.outputs ?? null, b.output)) return false;
    if (!fits(b, b.input, b.output, remaining)) return false;
    if (hasStep(b)) {
      if (!validStep(b, step)) return false;
      b.step = step!;
    }
    Object.assign(b, { turnIn, turnOut, total, worked, starved, blocked });
    if (remaining >= 0) {
      if (!b.recipe) return false;
      b.busyUntil = site.tick + remaining;
      if (remaining > 0) site.clock.add(site.tick, b.busyUntil, b);
    }
    if (b.recipe) b.status = machineStatus(b);
  }
  return true;
}
