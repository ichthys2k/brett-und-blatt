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
/** Über mehr Zentimeter Unterschied gibt eine Welle keine Kraft weiter. Über Geländestufen führt nur das Gestänge. */
export const MAX_SHAFT_STEP = 10;
/** So viele Felder weit reicht das Gestänge von einem Bock zum nächsten. */
export const ROD_REACH = 8;
/** So viel Wasser gibt ein Stauweiher dazu, wenn er gespeist wird. */
export const POND_WATER = 4;
/** So viele Zentimeter muss der Boden rund um einen Stauweiher höher liegen. */
export const POND_DEPTH = 100;
/** Eine Kuppe überragt das Land in dieser Entfernung (Felder) um so viele Zentimeter. */
export const HILLTOP_RADIUS = 12;
export const HILLTOP_RISE = 200;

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
 * `wheel`: Wasserrad der Stufen ohne Gelände, treibt alles an. `shaft`: Welle, gibt die Kraft weiter (`power.ts`).
 * `drive`: Antrieb mit Kraftpunkten. `rod`: Bock der Stangenkunst. `channel`: Wassergraben oder Rinne.
 * `pond`: Stauweiher (`water.ts`). `tip`: Kippe, schüttet Erde von der Bahn auf eine Halde (`deposits.ts`).
 * `scoop`: Erdlader, das Gegenstück: lädt Erde von der Halde auf die Bahn.
 */
export type BuildingKind = 'machine' | 'router' | 'sorter' | 'store' | 'yard' | 'target' | 'wheel' | 'shaft' | 'drive' | 'rod' | 'channel' | 'pond' | 'tip' | 'scoop' | 'fence';

/** Woher ein Antrieb seine Kraft nimmt und wie viele Kraftpunkte er höchstens liefert. */
export type DriveSpec =
  /** Mensch oder Tier, immer gleich viel. */
  | { source: 'steady'; points: number }
  /** Dreht sich nur auf der Alb und auf Kuppen. */
  | { source: 'wind'; points: number }
  /** Hängt neben Bach oder Graben im Wasser. Volle Kraft ab `water`, sonst anteilig. */
  | { source: 'stream'; points: number; water: number }
  /** Wasser fällt von oben darauf: 1 Wasser, das 1 m fällt, gibt 1 Kraftpunkt. Mehr als `fall` Zentimeter nutzt es nicht. */
  | { source: 'fall'; points: number; fall: number };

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
  /** Nur Halteplätze: So viele freie Felder dürfen zwischen ihm und einer Werkstatt liegen, die er bedient (`stops.ts`). */
  reach?: number;
  /** Nur Halteplätze: Alle so viele Takte trägt der Träger eine Ware. Teiler von 20. */
  period?: Tick;
  maxPerSite?: number;
  /** Nur Antriebe. */
  drive?: DriveSpec;
  /** Kraftbedarf in Punkten. Ohne Angabe: Werkstätten `WORKSHOP_LOAD`, Quellen nichts. */
  load?: number;
  /** Großes Gerät: steht ohne Kraft still, statt nur langsam zu arbeiten. */
  heavy?: true;
  /** Gehört zum Bauen im Gelände. Die Stufen ohne Gelände bieten es nicht an. */
  terrain?: true;
}

export interface Recipe {
  id: number;
  /** Kennung der Quelle oder Werkstatt. */
  building: number;
  inputs: readonly Amount[];
  outputs: readonly Amount[];
  /** Durch 2 teilbar, damit Wasserkraft das Tempo ohne Rundung verdoppeln kann. Bei Farmen gilt die Zahl je Tier oder Feld. */
  ticks: number;
  /**
   * Nur Farmen: Höchstzahl der Tiere oder Ackerfelder je Gebäude. Der Takt teilt sich durch die Zahl, die das Gebäude hat
   * (aufgerundet). Ohne Tiere steht es still, verloren geht nichts.
   */
  herd?: number;
  /**
   * Abraum: Das zweite Produkt fällt nur bei jedem vierten Arbeitsgang an. Den Zähler hält `BuildingNode.step`. Passt es dann
   * nicht mehr hinein, steht die Quelle.
   */
  spoil?: 4;
  /** Entfallen: Bestehende Fabriken rechnen damit weiter, angeboten wird es nicht mehr. */
  retired?: true;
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
  /**
   * Bäche: Felder, auf denen nichts gebaut wird, und das Wasser, das alle Gräben zusammen daraus nehmen können. Der
   * Wasserspiegel liegt so hoch wie das Feld.
   */
  streams?: readonly { cells: readonly CellKey[]; flow: number }[];
  /** Liegt auf der Alb: überall genug Wind. */
  windy?: true;
  /** Waren, die es hier nur aus Vorkommen gibt (`deposits.ts`). Alle übrigen Quellen sind unbegrenzt. */
  mined?: readonly WareId[];
  /** Höchstzahl der Quellen und Werkstätten. */
  maxMachines: number;
  maxBelts: number;
  /** Höchstbestand je Ware, den Bahnen und Züge auffüllen. Rückgaben dürfen darüber gehen. */
  stockLimit: number;
  /** Werkstätten kosten Material aus dem Bestand. In der Tüftelwerkstatt nicht. */
  charged: boolean;
}

/**
 * Linie von einem Ort zu einem anderen (`lines.ts`). Ohne die Angaben ab `vehicles` ist es eine einfache Verbindung:
 * ein Wagen, vom Bestand zum Bestand, hin so lang wie zurück, Abfahrt nur voll.
 */
export interface RouteSpec {
  to: SiteId;
  ware: WareId;
  /** Abgefahren wird erst mit voller Ladung. */
  capacity: number;
  /** Einfache Fahrt, mindestens `MIN_TRAVEL_TICKS`. */
  travelTicks: number;
  /** Fahrzeuge der Linie, 1 bis `MAX_VEHICLES`. Sie fahren gleichmäßig verteilt ab. */
  vehicles?: number;
  /** Rückfahrt, ohne Angabe wie die Hinfahrt. Mindestens `MIN_TRAVEL_TICKS`. */
  backTicks?: number;
  /** „Was da ist“: Abfahrt schon ab einer Ware. */
  partial?: true;
  /** Halteplatz oder Lager am eigenen Ort, aus dem geladen wird, statt aus dem Bestand. */
  from?: number;
  /** Halteplatz oder Lager am Zielort, in das entladen wird, statt in den Bestand. */
  stop?: number;
  /** Nur fürs Bild: welches Fahrzeug fährt (`VEHICLE_LOADS`). */
  vehicle?: number;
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
  /** Rückfahrt, wenn sie nicht so lang ist wie die Hinfahrt. */
  back?: Tick;
  /** Lager am Zielort, in das entladen wird. */
  stop?: number;
}
