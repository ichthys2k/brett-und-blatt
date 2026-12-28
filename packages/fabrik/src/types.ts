/**
 * Datenmodell des Fabrikkerns. Zeiten, Mengen und Orte sind immer ganze Zahlen.
 * Gespeichert wird nur, was gebaut wurde, und der laufende Zustand; Bahnstränge,
 * Verbindungen und Kreise leitet der Kern daraus ab (`topology.ts`).
 */

/** Platz im Warenkatalog, nie umsortieren. */
export type WareId = number;
/** 1/20 Sekunde. */
export type Tick = number;
/** `y * width + x` auf der Baufläche des Orts. */
export type CellKey = number;
/** Feste Kennung eines Werkorts, nie neu vergeben. */
export type SiteId = number;
/** 0 Osten, 1 Süden, 2 Westen, 3 Norden. */
export type Dir = 0 | 1 | 2 | 3;
/** 1 einfache Bahn, 2 schnelle Bahn. */
export type Tier = 1 | 2;
/**
 * Eine Spur: `Feld * 2`, auf der Brücke `Feld * 2 + 1`. So passen zwei Bahnen übereinander.
 */
export type LaneKey = number;

export const TICKS_PER_SECOND = 20;
export const TICKS_PER_MINUTE = 1200;
/** Kürzeste Fahrt zwischen zwei Orten; so weit darf ein Ort den anderen vorausrechnen. */
export const MIN_TRAVEL_TICKS = 800;
/** Nach so vielen Feldern wird ein Strang geteilt. */
export const MAX_STRAND_CELLS = 64;
/** Höchststeigung: So viele Zentimeter darf eine Bahn von einem Feld (1 m) zum nächsten steigen oder fallen. */
export const MAX_RISE = 50;
/** So viele Zentimeter dürfen die Felder unter einem Gebäude auseinanderliegen. */
export const MAX_UNEVEN = 10;

export interface BeltCell {
  at: CellKey;
  dir: Dir;
  tier: Tier;
  /** Zweite Bahn über dem Feld, quer zur unteren. */
  bridge?: true;
}

/** Menge einer Ware. */
export type Amount = readonly [ware: WareId, count: number];

/**
 * `machine`: Quelle oder Werkstatt mit Rezept. `router`: Weiche und Zusammenführung.
 * `sorter`: Sortierweiche. `store`: Lager in der Bahn mit eigenem Inhalt.
 * `yard`: Werkhof, die Tür zum Bestand des Orts. `target`: Ziel, das Waren verbraucht.
 * `wheel`: Wasserrad. `shaft`: Welle, gibt die Kraft weiter (`power.ts`).
 */
export type BuildingKind = 'machine' | 'router' | 'sorter' | 'store' | 'yard' | 'target' | 'wheel' | 'shaft';

export interface BuildingType {
  id: number;
  key: string;
  name: string;
  kind: BuildingKind;
  /** Grundfläche in Feldern, höchstens 8 × 8. */
  width: number;
  height: number;
  cost: readonly Amount[];
  /** Nur Lager: Zahl der Waren, die hineinpassen. */
  capacity?: number;
  maxPerSite?: number;
}

export interface Recipe {
  id: number;
  /** Kennung der Quelle oder Werkstatt. */
  building: number;
  inputs: readonly Amount[];
  outputs: readonly Amount[];
  /** Durch 2 teilbar, damit Wasserkraft das Tempo ohne Rundung verdoppeln kann. */
  ticks: number;
}

/** Ein Werkort, wie ihn die Daten beschreiben. */
export interface SiteSpec {
  id: SiteId;
  key: string;
  name: string;
  width: number;
  height: number;
  /** Wasser, Felsen und Wege. */
  blocked?: readonly CellKey[];
  /** Höchstzahl der Quellen und Werkstätten. */
  maxMachines: number;
  maxBelts: number;
  /** Höchstbestand je Ware, den Bahnen und Züge auffüllen. Rückgaben dürfen darüber gehen. */
  stockLimit: number;
  /** Werkstätten kosten Material aus dem Bestand. In der Tüftelwerkstatt nicht. */
  charged: boolean;
}

/** Verbindung von einem Ort zu einem anderen, mit genau einem Wagen, Zug oder Boot. */
export interface RouteSpec {
  to: SiteId;
  ware: WareId;
  /** Abgefahren wird erst mit voller Ladung. */
  capacity: number;
  /** Einfache Fahrt, mindestens `MIN_TRAVEL_TICKS`. */
  travelTicks: number;
}

/** Alles, was zwischen zwei Orten geschieht. `cargo` fährt hin, `return` leer zurück. */
export interface TrainMessage {
  kind: 'cargo' | 'return';
  /** Ort, dem die Verbindung gehört. */
  owner: SiteId;
  route: number;
  /** Ort, an dem der Zug ankommt. */
  to: SiteId;
  ware: WareId;
  load: number;
  depart: Tick;
  arrive: Tick;
}
