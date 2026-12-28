/** Laufender Zustand eines Werkorts: ein Rechengebiet, das nur über Züge mit anderen verbunden ist. */
import { WARES } from './catalog';
import { Clock } from './clock';
import type { Deposit } from './deposits';
import type { Fold } from './fold';
import type { Heights } from './heights';
import type {
  BuildingType, Dir, LaneKey, Recipe, RouteSpec, SiteSpec, Tick, TrainMessage, WareId,
} from './types';

/**
 * Knoten zwischen den Bahnsträngen. Die Kennung bestimmt die Reihenfolge innerhalb eines Takts:
 * erst Gebäude nach Nummer, dann Stöße zwischen zwei Strängen nach Feld, zuletzt der Fernverkehr.
 */
export interface Node {
  key: number;
  kind: 'building' | 'joint' | 'traffic';
  /** Nach Anschlussstelle geordnet. */
  ins: Strand[];
  outs: Strand[];
  /** Steht schon in der Warteschlange dieses Takts. */
  queued: boolean;
  round: number;
  dead: boolean;
}
export const JOINT_BASE = 2 ** 32;
export const TRAFFIC_KEY = 2 ** 40;

export type MachineStatus = 'worked' | 'starved' | 'blocked';

export interface BuildingNode extends Node {
  kind: 'building';
  id: number;
  type: BuildingType;
  at: number;
  recipe: Recipe | null;
  /** Gewählte Ware von Sortierweiche, Lager, Werkhof oder Ziel, sonst -1. */
  filter: number;
  /** Je Zutat des Rezepts, beim Lager je Ware des Katalogs. */
  input: number[];
  output: number[];
  /** -1, solange nichts in Arbeit ist. */
  busyUntil: Tick;
  /** Anschlussstelle, bei der die nächste Runde über Ein- bzw. Ausgänge beginnt. */
  turnIn: number;
  turnOut: number;
  /** Hergestellte bzw. am Ziel angekommene Waren. */
  total: number;
  worked: number;
  starved: number;
  blocked: number;
  status: MachineStatus;
  since: Tick;
  /** Bekommt Kraft. Mit genug Kraft arbeitet eine Werkstatt doppelt so schnell. Abgeleitet, nie gespeichert. */
  powered: boolean;
  /** Kraftnetz, an dem die Werkstatt hängt. Abgeleitet. */
  net: PowerNet | null;
  /** Kraftpunkte, die ein Antrieb gerade liefert. Abgeleitet. */
  points: number;
  /** Wasser, das durch Graben, Weiher oder Rad fließt. Abgeleitet. */
  flow: number;
  /** Quelle, die nur mit Vorkommen arbeitet, und ihr Vorkommen. Abgeleitet. */
  mines: boolean;
  deposit: Deposit | null;
  /** Nur Farmen: Zahl der Tiere oder Ackerfelder. */
  herd: number;
  /** Nur beim gefalteten Haus: sein Innenleben und der laufende oder nächste Schritt des Rezepts. */
  fold: Fold | null;
  /** Beim gefalteten Haus der Schritt, beim Halteplatz die Nummer der zuletzt bedienten Werkstatt. */
  step: number;
  /** Halteplatz: Werkstätten in Reichweite, nach Nummer. Werkstatt: Halteplätze, die sie bedienen. Abgeleitet. */
  near: BuildingNode[];
  /** Halteplatz: letzter Trägergang und gestellter Wecker. Nie gespeichert. */
  went: Tick;
  alarm: Tick;
}

/** Alles, was über Wellen, Gestänge und gemeinsame Werkstätten zusammenhängt, teilt sich eine Summe Kraft. */
export interface PowerNet {
  /** Kraftpunkte aller Antriebe. */
  supply: number;
  /** Bedarf aller Werkstätten. */
  demand: number;
  /** Ein Wasserrad der Stufen ohne Gelände treibt an, was daran hängt, ohne zu zählen. */
  free: boolean;
}

/** Bahn zwischen zwei Knoten, abgeleitet. Die Kennung ist das erste Feld. */
export interface Strand {
  first: LaneKey;
  lanes: LaneKey[];
  ticksPerCell: number;
  from: Node | null;
  to: Node | null;
  /** Anschlussstelle am Gebäude, `Seite * 8 + Versatz`. */
  fromPort: number;
  toPort: number;
  /** Richtung des letzten Felds. */
  endDir: Dir;
  ware: Uint8Array;
  /** Eintrittstakt, doppelte Genauigkeit, aber immer ganzzahlig. */
  entered: Float64Array;
  head: number;
  count: number;
  lastOut: Tick;
  loop: Loop | null;
  dead: boolean;
}

/** Bahnen, die über Weichen und Zusammenführungen einen Kreis bilden. */
export interface Loop {
  strands: Strand[];
  /** Freie Felder im ganzen Kreis. Von außen darf nur hinein, wer danach noch eines übrig lässt. */
  free: number;
  /** Knoten, an denen von außen Waren hineinwollen. */
  entries: Node[];
}

export interface Route extends RouteSpec {
  id: number;
  /** Abgerissen, der Zug fährt noch zu Ende. */
  closed: boolean;
  /** Fahrzeuge zu Hause. Nach einer Verkleinerung kann die Zahl unter 0 liegen, bis die überzähligen zurück sind. */
  docked: number;
  /** Letzte Abfahrt (0 = noch keine) und Dauer des letzten Umlaufs (nur bei einem Fahrzeug, sonst 0). */
  lastDepart: Tick;
  round: number;
}

export interface Site {
  spec: SiteSpec;
  id: number;
  width: number;
  height: number;
  blocked: Uint8Array;
  /** Höhe je Feld in Zentimetern, `null` = überall 0. Wird bei einer Änderung ersetzt, nie beschrieben. */
  heights: Heights;
  /** Bis einschließlich hierher ist gerechnet. */
  tick: Tick;
  stock: number[];
  delivered: number[];
  produced: number[];
  consumed: number[];
  /** Je Spur: 0 leer, sonst Richtung und Bahnart (`grid.ts`). */
  lanes: Uint8Array;
  /** Je Feld die Kennung des Gebäudes, 0 = frei. */
  owner: Int32Array;
  laneStrand: (Strand | null)[];
  strands: Map<LaneKey, Strand>;
  /** Stöße zwischen zwei Strängen, nach dem ersten Feld des hinteren. */
  joints: Map<LaneKey, Node>;
  buildings: Map<number, BuildingNode>;
  nextBuilding: number;
  belts: number;
  machines: number;
  yards: BuildingNode[];
  /** Halteplätze nach Nummer, abgeleitet. */
  stops: BuildingNode[];
  deposits: Map<number, Deposit>;

  routes: Map<number, Route>;
  nextRoute: number;
  /** Züge anderer Orte, die hier entladen. */
  waiting: TrainMessage[];
  /** Züge, die hierher unterwegs sind, nach Ankunft geordnet. */
  inbox: TrainMessage[];
  /** Abgefahrene Züge, die `factory.ts` dem Zielort übergibt. */
  outbox: TrainMessage[];
  traffic: Node;

  clock: Clock<Node>;
  queue: Node[];
  /** Kennung und Runde des Knotens, der gerade an der Reihe ist. */
  running: boolean;
  currentKey: number;
  currentRound: number;
  /** Zahl der Besuche seit dem Laden, Maß für den Rechenaufwand. */
  visits: number;
}

export const emptyGoods = (): number[] => new Array<number>(WARES.length).fill(0);

export function createSite(spec: SiteSpec, stock: Partial<Record<WareId, number>> = {}, tick: Tick = 0, heights: Heights = null): Site {
  const cells = spec.width * spec.height;
  if (heights && heights.length !== cells) throw new Error('Höhen passen nicht zur Baufläche');
  const blocked = new Uint8Array(cells);
  for (const cell of spec.blocked ?? []) blocked[cell] = 1;
  for (const { cells: bed } of spec.streams ?? []) for (const cell of bed) blocked[cell] = 1;
  const goods = emptyGoods();
  for (const [ware, n] of Object.entries(stock)) goods[Number(ware)] = n ?? 0;
  return {
    spec, id: spec.id, width: spec.width, height: spec.height, blocked, heights, tick,
    stock: goods, delivered: emptyGoods(), produced: emptyGoods(), consumed: emptyGoods(),
    lanes: new Uint8Array(cells * 2), owner: new Int32Array(cells),
    laneStrand: new Array<Strand | null>(cells * 2).fill(null),
    strands: new Map(), joints: new Map(), buildings: new Map(), nextBuilding: 1, belts: 0, machines: 0, yards: [], stops: [], deposits: new Map(),
    routes: new Map(), nextRoute: 1, waiting: [], inbox: [], outbox: [],
    traffic: { key: TRAFFIC_KEY, kind: 'traffic', ins: [], outs: [], queued: false, round: 0, dead: false },
    clock: new Clock(), queue: [], running: false, currentKey: -1, currentRound: 0, visits: 0,
  };
}

/** Lage der `j`-ten Ware von vorn im Ringpuffer. */
export const slotOf = (s: Strand, j: number): number => (s.head + j) % s.lanes.length;

/** Weckt einen Knoten: im laufenden Takt noch in dieser oder der nächsten Runde, sonst im nächsten Takt. */
export function wake(site: Site, node: Node | null): void {
  if (!node || node.dead) return;
  if (!site.running) {
    site.clock.add(site.tick, site.tick + 1, node);
    return;
  }
  if (node.queued) return;
  node.queued = true;
  node.round = node.key > site.currentKey ? site.currentRound : site.currentRound + 1;
  push(site.queue, node);
}

export function schedule(site: Site, node: Node | null, tick: Tick): void {
  if (!node || node.dead) return;
  if (tick <= site.tick) wake(site, node);
  else site.clock.add(site.tick, tick, node);
}

const before = (a: Node, b: Node): boolean => (a.round !== b.round ? a.round < b.round : a.key < b.key);

export function push(heap: Node[], node: Node): void {
  let i = heap.length;
  heap.push(node);
  while (i > 0) {
    const parent = (i - 1) >> 1;
    if (!before(node, heap[parent]!)) break;
    heap[i] = heap[parent]!;
    i = parent;
  }
  heap[i] = node;
}

export function pop(heap: Node[]): Node {
  const top = heap[0]!;
  const last = heap.pop()!;
  if (heap.length === 0) return top;
  let i = 0;
  for (;;) {
    let child = 2 * i + 1;
    if (child >= heap.length) break;
    if (child + 1 < heap.length && before(heap[child + 1]!, heap[child]!)) child++;
    if (!before(heap[child]!, last)) break;
    heap[i] = heap[child]!;
    i = child;
  }
  heap[i] = last;
  return top;
}
