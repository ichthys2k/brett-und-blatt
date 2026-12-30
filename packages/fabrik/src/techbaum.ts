/**
 * Der Techbaum fürs Gelände als reine Daten: was der Katalog selbst nicht sagt. Kapitel, Großwerke, Handelsposten, Herkunft
 * der Rohstoffe und die Preise, die von den Stufen abweichen. Der Kern liest davon noch nichts, der Testspieler (`testing/player.ts`) spielt danach.
 * Stand 28.12.2026. Alle Zahlen sind Startwerte für den Testspieler.
 */
import { WARES } from './catalog';
import type { BuildingKey, WareKey } from './catalog';
import type { Recipe } from './types';

export type Goods = Partial<Record<WareKey, number>>;

export interface Chapter {
  chapter: number;
  name: string;
  /** Geplante Spielzeit in Stunden. */
  hours: number;
  greatWork: {
    name: string;
    /** Anteil der Kapitelzeit, in dem das Großwerk beliefert wird. */
    deliveryShare: number;
    /** Liefermenge je Minute, nach der geplant wurde. */
    ratePerMinute: Goods;
    bill: Goods;
    /** Zehn Abschnitte, zusammen `bill`. In Abwesenheit füllt sich nur der laufende. */
    sections: readonly Goods[];
  };
}

export const CHAPTERS: readonly Chapter[] = [
  {
    chapter: 1, name: 'Siedlung', hours: 2,
    greatWork: {
      name: 'Erstes Haus', deliveryShare: 0.5,
      ratePerMinute: { board: 4, limestone: 1 },
      bill: { board: 240, limestone: 60 },
      sections: [
        { board: 24, limestone: 6 },
        { board: 24, limestone: 6 },
        { board: 24, limestone: 6 },
        { board: 24, limestone: 6 },
        { board: 24, limestone: 6 },
        { board: 24, limestone: 6 },
        { board: 24, limestone: 6 },
        { board: 24, limestone: 6 },
        { board: 24, limestone: 6 },
        { board: 24, limestone: 6 },
      ],
    },
  },
  {
    chapter: 2, name: 'Dorf', hours: 6,
    greatWork: {
      name: 'Dorfmühle und Backhaus', deliveryShare: 0.5,
      ratePerMinute: { jug: 4, brick: 10, mortar: 8, mutschel: 6 },
      bill: { jug: 720, brick: 1800, mortar: 1440, mutschel: 1080 },
      sections: [
        { jug: 72, brick: 180, mortar: 144, mutschel: 108 },
        { jug: 72, brick: 180, mortar: 144, mutschel: 108 },
        { jug: 72, brick: 180, mortar: 144, mutschel: 108 },
        { jug: 72, brick: 180, mortar: 144, mutschel: 108 },
        { jug: 72, brick: 180, mortar: 144, mutschel: 108 },
        { jug: 72, brick: 180, mortar: 144, mutschel: 108 },
        { jug: 72, brick: 180, mortar: 144, mutschel: 108 },
        { jug: 72, brick: 180, mortar: 144, mutschel: 108 },
        { jug: 72, brick: 180, mortar: 144, mutschel: 108 },
        { jug: 72, brick: 180, mortar: 144, mutschel: 108 },
      ],
    },
  },
  {
    chapter: 3, name: 'Marktrecht', hours: 12,
    greatWork: {
      name: 'Marktplatz', deliveryShare: 0.5,
      ratePerMinute: { ashlar: 10, cloth: 3, rope: 2, 'wooden-gear': 3, mortar: 8 },
      bill: { ashlar: 3600, cloth: 1080, rope: 720, 'wooden-gear': 1080, mortar: 2880 },
      sections: [
        { ashlar: 360, cloth: 108, rope: 72, 'wooden-gear': 108, mortar: 288 },
        { ashlar: 360, cloth: 108, rope: 72, 'wooden-gear': 108, mortar: 288 },
        { ashlar: 360, cloth: 108, rope: 72, 'wooden-gear': 108, mortar: 288 },
        { ashlar: 360, cloth: 108, rope: 72, 'wooden-gear': 108, mortar: 288 },
        { ashlar: 360, cloth: 108, rope: 72, 'wooden-gear': 108, mortar: 288 },
        { ashlar: 360, cloth: 108, rope: 72, 'wooden-gear': 108, mortar: 288 },
        { ashlar: 360, cloth: 108, rope: 72, 'wooden-gear': 108, mortar: 288 },
        { ashlar: 360, cloth: 108, rope: 72, 'wooden-gear': 108, mortar: 288 },
        { ashlar: 360, cloth: 108, rope: 72, 'wooden-gear': 108, mortar: 288 },
        { ashlar: 360, cloth: 108, rope: 72, 'wooden-gear': 108, mortar: 288 },
      ],
    },
  },
  {
    chapter: 4, name: 'Reichsstadt', hours: 20,
    greatWork: {
      name: 'Stadtmauer', deliveryShare: 0.5,
      ratePerMinute: { ashlar: 20, mortar: 20, nails: 12, tool: 2, mutschel: 10 },
      bill: { ashlar: 12000, mortar: 12000, nails: 7200, tool: 1200, mutschel: 6000 },
      sections: [
        { ashlar: 1200, mortar: 1200, nails: 720, tool: 120, mutschel: 600 },
        { ashlar: 1200, mortar: 1200, nails: 720, tool: 120, mutschel: 600 },
        { ashlar: 1200, mortar: 1200, nails: 720, tool: 120, mutschel: 600 },
        { ashlar: 1200, mortar: 1200, nails: 720, tool: 120, mutschel: 600 },
        { ashlar: 1200, mortar: 1200, nails: 720, tool: 120, mutschel: 600 },
        { ashlar: 1200, mortar: 1200, nails: 720, tool: 120, mutschel: 600 },
        { ashlar: 1200, mortar: 1200, nails: 720, tool: 120, mutschel: 600 },
        { ashlar: 1200, mortar: 1200, nails: 720, tool: 120, mutschel: 600 },
        { ashlar: 1200, mortar: 1200, nails: 720, tool: 120, mutschel: 600 },
        { ashlar: 1200, mortar: 1200, nails: 720, tool: 120, mutschel: 600 },
      ],
    },
  },
  {
    chapter: 5, name: 'Zünfte', hours: 20,
    greatWork: {
      name: 'Marienkirche', deliveryShare: 0.5,
      ratePerMinute: { 'red-cloth': 2, 'game-box': 0.5, ashlar: 16, mortar: 16, glass: 8, copper: 1, leather: 1, 'iron-gear': 2, bell: 0.02 },
      bill: { 'red-cloth': 1200, 'game-box': 300, ashlar: 9600, mortar: 9600, glass: 4800, copper: 600, leather: 600, 'iron-gear': 1200, bell: 12 },
      sections: [
        { 'red-cloth': 120, 'game-box': 30, ashlar: 960, mortar: 960, glass: 480, copper: 60, leather: 60, 'iron-gear': 120, bell: 1 },
        { 'red-cloth': 120, 'game-box': 30, ashlar: 960, mortar: 960, glass: 480, copper: 60, leather: 60, 'iron-gear': 120, bell: 1 },
        { 'red-cloth': 120, 'game-box': 30, ashlar: 960, mortar: 960, glass: 480, copper: 60, leather: 60, 'iron-gear': 120, bell: 1 },
        { 'red-cloth': 120, 'game-box': 30, ashlar: 960, mortar: 960, glass: 480, copper: 60, leather: 60, 'iron-gear': 120, bell: 1 },
        { 'red-cloth': 120, 'game-box': 30, ashlar: 960, mortar: 960, glass: 480, copper: 60, leather: 60, 'iron-gear': 120, bell: 2 },
        { 'red-cloth': 120, 'game-box': 30, ashlar: 960, mortar: 960, glass: 480, copper: 60, leather: 60, 'iron-gear': 120, bell: 1 },
        { 'red-cloth': 120, 'game-box': 30, ashlar: 960, mortar: 960, glass: 480, copper: 60, leather: 60, 'iron-gear': 120, bell: 1 },
        { 'red-cloth': 120, 'game-box': 30, ashlar: 960, mortar: 960, glass: 480, copper: 60, leather: 60, 'iron-gear': 120, bell: 1 },
        { 'red-cloth': 120, 'game-box': 30, ashlar: 960, mortar: 960, glass: 480, copper: 60, leather: 60, 'iron-gear': 120, bell: 1 },
        { 'red-cloth': 120, 'game-box': 30, ashlar: 960, mortar: 960, glass: 480, copper: 60, leather: 60, 'iron-gear': 120, bell: 2 },
      ],
    },
  },
  {
    chapter: 6, name: 'Druck', hours: 20,
    greatWork: {
      name: 'Druckerei und Schule', deliveryShare: 0.5,
      ratePerMinute: { leaflet: 6, book: 6, glass: 4, brick: 30, nails: 16 },
      bill: { leaflet: 3600, book: 3600, glass: 2400, brick: 18000, nails: 9600 },
      sections: [
        { leaflet: 360, book: 360, glass: 240, brick: 1800, nails: 960 },
        { leaflet: 360, book: 360, glass: 240, brick: 1800, nails: 960 },
        { leaflet: 360, book: 360, glass: 240, brick: 1800, nails: 960 },
        { leaflet: 360, book: 360, glass: 240, brick: 1800, nails: 960 },
        { leaflet: 360, book: 360, glass: 240, brick: 1800, nails: 960 },
        { leaflet: 360, book: 360, glass: 240, brick: 1800, nails: 960 },
        { leaflet: 360, book: 360, glass: 240, brick: 1800, nails: 960 },
        { leaflet: 360, book: 360, glass: 240, brick: 1800, nails: 960 },
        { leaflet: 360, book: 360, glass: 240, brick: 1800, nails: 960 },
        { leaflet: 360, book: 360, glass: 240, brick: 1800, nails: 960 },
      ],
    },
  },
  {
    chapter: 7, name: 'Neuaufbau', hours: 20,
    greatWork: {
      name: 'Neue Stadt aus Stein', deliveryShare: 0.5,
      ratePerMinute: { scaffold: 2, ashlar: 30, brick: 40, mortar: 30, beam: 12, glass: 4 },
      bill: { scaffold: 1200, ashlar: 18000, brick: 24000, mortar: 18000, beam: 7200, glass: 2400 },
      sections: [
        { scaffold: 120, ashlar: 1800, brick: 2400, mortar: 1800, beam: 720, glass: 240 },
        { scaffold: 120, ashlar: 1800, brick: 2400, mortar: 1800, beam: 720, glass: 240 },
        { scaffold: 120, ashlar: 1800, brick: 2400, mortar: 1800, beam: 720, glass: 240 },
        { scaffold: 120, ashlar: 1800, brick: 2400, mortar: 1800, beam: 720, glass: 240 },
        { scaffold: 120, ashlar: 1800, brick: 2400, mortar: 1800, beam: 720, glass: 240 },
        { scaffold: 120, ashlar: 1800, brick: 2400, mortar: 1800, beam: 720, glass: 240 },
        { scaffold: 120, ashlar: 1800, brick: 2400, mortar: 1800, beam: 720, glass: 240 },
        { scaffold: 120, ashlar: 1800, brick: 2400, mortar: 1800, beam: 720, glass: 240 },
        { scaffold: 120, ashlar: 1800, brick: 2400, mortar: 1800, beam: 720, glass: 240 },
        { scaffold: 120, ashlar: 1800, brick: 2400, mortar: 1800, beam: 720, glass: 240 },
      ],
    },
  },
  {
    chapter: 8, name: 'Eisenbahn', hours: 30,
    greatWork: {
      name: 'Bahnnetz und Bahnhof', deliveryShare: 0.5,
      ratePerMinute: { 'drive-belt': 1, gravel: 20, sleeper: 10, rail: 5, 'iron-gear': 2, brick: 10, glass: 3 },
      bill: { 'drive-belt': 900, gravel: 18000, sleeper: 9000, rail: 4500, 'iron-gear': 1800, brick: 9000, glass: 2700 },
      sections: [
        { 'drive-belt': 90, gravel: 1800, sleeper: 900, rail: 450, 'iron-gear': 180, brick: 900, glass: 270 },
        { 'drive-belt': 90, gravel: 1800, sleeper: 900, rail: 450, 'iron-gear': 180, brick: 900, glass: 270 },
        { 'drive-belt': 90, gravel: 1800, sleeper: 900, rail: 450, 'iron-gear': 180, brick: 900, glass: 270 },
        { 'drive-belt': 90, gravel: 1800, sleeper: 900, rail: 450, 'iron-gear': 180, brick: 900, glass: 270 },
        { 'drive-belt': 90, gravel: 1800, sleeper: 900, rail: 450, 'iron-gear': 180, brick: 900, glass: 270 },
        { 'drive-belt': 90, gravel: 1800, sleeper: 900, rail: 450, 'iron-gear': 180, brick: 900, glass: 270 },
        { 'drive-belt': 90, gravel: 1800, sleeper: 900, rail: 450, 'iron-gear': 180, brick: 900, glass: 270 },
        { 'drive-belt': 90, gravel: 1800, sleeper: 900, rail: 450, 'iron-gear': 180, brick: 900, glass: 270 },
        { 'drive-belt': 90, gravel: 1800, sleeper: 900, rail: 450, 'iron-gear': 180, brick: 900, glass: 270 },
        { 'drive-belt': 90, gravel: 1800, sleeper: 900, rail: 450, 'iron-gear': 180, brick: 900, glass: 270 },
      ],
    },
  },
];

/** Erstes Kapitel, in dem es die Ware gibt. */
export const WARE_CHAPTER: Readonly<Record<WareKey, number>> = {
  wood: 1, limestone: 1, clay: 1, water: 1, grain: 1, 'river-sand': 2,
  wool: 3, flax: 3, 'bog-iron': 4, hides: 5, 'quartz-sand': 5, 'copper-ore': 5,
  rags: 6, 'oil-shale': 6, resin: 6, board: 1, flour: 2, dough: 2,
  mutschel: 2, charcoal: 2, quicklime: 2, mortar: 2, brick: 2, ashlar: 3,
  yarn: 3, cloth: 3, rope: 3, 'wooden-gear': 3, iron: 4, nails: 4,
  tool: 4, potash: 5, glass: 5, copper: 5, leather: 5, 'iron-gear': 5,
  bell: 5, paper: 6, oil: 6, ink: 6, book: 6, beam: 7,
  gravel: 8, rail: 8, sleeper: 8, salt: 5, 'raw-jug': 2, jug: 2,
  madder: 5, 'red-cloth': 5, 'game-board': 5, figure: 5, pouch: 5, 'game-box': 5,
  leaflet: 6, bamboo: 7, scaffold: 7, rubber: 8, 'drive-belt': 8,
  eggs: 2, milk: 2, meat: 5, soil: 2,
};

export interface Source {
  area: string;
  /** Fernland: nicht abbaubar, nach der selbst gesammelten ersten Probe liefert der Handelsposten. */
  farLand: boolean;
  /** Bis einschließlich dieses Kapitels nur Abbau von Hand, das Gebäude kommt danach. */
  handUntilChapter?: number;
  /** Erst mit diesem Übergang über den Fluss lässt sich die Ware heimholen. */
  crossing?: CrossingKey;
}

/** Woher die Rohstoffe kommen. */
export const SOURCES: Readonly<Partial<Record<WareKey, Source>>> = {
  wood: { area: 'Heimat', farLand: false },
  limestone: { area: 'Albtrauf und Vorland', farLand: false, handUntilChapter: 1 },
  clay: { area: 'Heimat', farLand: false },
  water: { area: 'Heimat', farLand: false },
  grain: { area: 'Heimat', farLand: false },
  'river-sand': { area: 'Heimat', farLand: false },
  wool: { area: 'Albtrauf und Vorland', farLand: false },
  flax: { area: 'Albtrauf und Vorland', farLand: false },
  'bog-iron': { area: 'Albhochfläche', farLand: false },
  hides: { area: 'Heimat', farLand: false },
  // Der ganze Sand der Wüste ist Quarzsand, unbegrenzt. Die Hürde ist nur der Weg über den Fluss.
  'quartz-sand': { area: 'Wüste', farLand: false, crossing: 'bridge' },
  'copper-ore': { area: 'Bambusberge', farLand: true },
  rags: { area: 'Heimat', farLand: false },
  'oil-shale': { area: 'Albtrauf und Vorland', farLand: false },
  resin: { area: 'Regenwald', farLand: true },
  salt: { area: 'Heimat', farLand: false },
  madder: { area: 'Heimat', farLand: false },
  bamboo: { area: 'Bambusberge', farLand: true },
  rubber: { area: 'Regenwald', farLand: true },
  eggs: { area: 'Heimat', farLand: false },
  milk: { area: 'Heimat', farLand: false },
  meat: { area: 'Heimat', farLand: false },
  soil: { area: 'Heimat', farLand: false },
};

/** Ab diesem Kapitel darf man ein Gebäude bauen. Antriebe stehen nur dort, wo der Techbaum eine Technik dafür nennt. */
export const BUILDING_CHAPTER: Readonly<Partial<Record<BuildingKey, number>>> = {
  woodlot: 1, quarry: 2, 'clay-pit': 1, well: 1, field: 1,
  'gravel-bank': 2, pasture: 3, 'flax-field': 3, 'ore-mine': 4, ranch: 5,
  'trading-post': 5, 'sand-pit': 5, 'rag-collector': 6, 'shale-quarry': 6, sawmill: 1, mill: 2,
  'kneading-room': 2, oven: 2, 'charcoal-pile': 2, 'lime-kiln': 2, 'mortar-hut': 2,
  brickworks: 2, stonemason: 3, 'spinning-room': 3, loom: 3, ropery: 3,
  wheelwright: 3, furnace: 4, 'nail-forge': 4, smithy: 4, 'ash-house': 5,
  glassworks: 5, 'copper-works': 5, tannery: 5, 'gear-forge': 5, foundry: 5,
  'paper-mill': 6, retort: 6, 'ink-kitchen': 6, 'book-press': 6, carpentry: 7,
  crusher: 8, 'rolling-mill': 8, 'sleeper-works': 8, 'salt-spring': 5, pottery: 2,
  kiln: 2, 'madder-garden': 5, 'dye-works': 5, joinery: 5, lathe: 5,
  'sewing-room': 5, 'game-packer': 5, 'print-shop': 6, 'scaffold-works': 7, 'belt-maker': 8,
  'horse-gin': 2, 'undershot-wheel': 3, 'overshot-wheel': 3, channel: 3, flatrod: 5,
  'mill-pond': 7, 'stack-yard': 2, warehouse: 3, landing: 4, 'griffin-roost': 6,
  'farm-field': 2, 'hen-run': 2, 'sheep-pen': 3, 'goat-pen': 2, 'cow-pen': 2, tip: 2, 'earth-loader': 2,
};

/**
 * Preise im Gelände für Gebäude, die es schon in den Stufen gibt. Deren Preise im Katalog bleiben, damit alte Stände gleich
 * rechnen (dort kostet eine Werkstatt 10 Bretter, eine Quelle nichts). Alle übrigen Gebäude kosten auch im Gelände, was der
 * Katalog sagt.
 */
export const TERRAIN_COSTS: Readonly<Partial<Record<BuildingKey, Goods>>> = {
  woodlot: {},
  'clay-pit': { wood: 10 },
  well: { wood: 10 },
  field: { wood: 10 },
  pasture: { board: 10, ashlar: 8 },
  'rag-collector': { brick: 30, nails: 16, glass: 6 },
  sawmill: { wood: 20 },
  mill: { board: 10, limestone: 10 },
  'kneading-room': { board: 10, limestone: 10 },
  oven: { board: 10, limestone: 10 },
  brickworks: { board: 10, limestone: 10 },
  'spinning-room': { board: 10, ashlar: 8 },
  loom: { board: 10, ashlar: 8 },
  'paper-mill': { brick: 30, nails: 16, glass: 6 },
  'salt-spring': { ashlar: 10, brick: 20, nails: 16, tool: 2 },
  pottery: { board: 10, limestone: 10 },
  kiln: { board: 10, limestone: 10 },
  'madder-garden': { ashlar: 10, brick: 20, nails: 16, tool: 2 },
  'dye-works': { ashlar: 10, brick: 20, nails: 16, tool: 2 },
  joinery: { ashlar: 10, brick: 20, nails: 16, tool: 2 },
  lathe: { ashlar: 10, brick: 20, nails: 16, tool: 2 },
  'sewing-room': { ashlar: 10, brick: 20, nails: 16, tool: 2 },
  'game-packer': { ashlar: 10, brick: 20, nails: 16, tool: 2 },
  'print-shop': { brick: 30, nails: 16, glass: 6 },
};

/**
 * Handelsposten: je Fernware ein Rezept, also im Kern je Fernware ein Gebäude. Bezahlt wird je gelieferter Ware mit Heimatware
 * als Zutat des Rezepts (`payment` wiederholt das als Daten), Durchsatz ist die Zeit des Rezepts. Vor dem ersten Posten einer
 * Ware sammelt man selbst eine Probe (im Gelände: Zug `sample`), und Karren brauchen die Brücke.
 */
export const TRADE: {
  building: BuildingKey;
  wares: readonly WareKey[];
  payment: Readonly<Partial<Record<WareKey, Goods>>>;
  sample: { amount: number; minutes: number };
  crossing: CrossingKey;
} = {
  building: 'trading-post', wares: ['copper-ore', 'resin', 'bamboo', 'rubber'],
  // Startwert: alles kostet eine Mutschel je Stück.
  payment: {
    'copper-ore': { mutschel: 1 }, resin: { mutschel: 1 }, bamboo: { mutschel: 1 }, rubber: { mutschel: 1 },
  },
  sample: { amount: 1, minutes: 15 },
  crossing: 'bridge',
};

export type CrossingKey = 'ferry' | 'bridge';
export interface Crossing { key: CrossingKey; name: string; chapter: number; carries: readonly ('foot' | 'cart' | 'rail')[]; cost: Goods }

/** Über die Flüsse: die Fähre nur zu Fuß, Karren und Bahn brauchen die Brücke (ab Kapitel 5 mit der Wüste). */
export const CROSSINGS: readonly Crossing[] = [
  { key: 'ferry', name: 'Fähre', chapter: 1, carries: ['foot'], cost: {} },
  { key: 'bridge', name: 'Brücke', chapter: 5, carries: ['foot', 'cart', 'rail'], cost: { ashlar: 60, brick: 40, nails: 40 } },
];

export type ToolKey = 'hand' | 'stone' | 'iron';
export interface Tool { key: ToolKey; name: string; chapter: number; secondsPerWare: number; cost: Goods }

/** Werkzeugleiter für den Abbau von Hand. 15 Sekunden je Stück sind die 4 Kalkstein je Minute aus dem Modell. */
export const TOOLS: readonly Tool[] = [
  { key: 'hand', name: 'bloße Hand', chapter: 1, secondsPerWare: 15, cost: {} },
  { key: 'stone', name: 'Steinwerkzeug', chapter: 1, secondsPerWare: 10, cost: { wood: 5, limestone: 5 } },
  { key: 'iron', name: 'Eisenwerkzeug', chapter: 4, secondsPerWare: 6, cost: { tool: 1 } },
];

/** Was sich von Hand abbauen lässt, mit dem kleinsten Werkzeug dafür. */
export const HAND_WARES: Readonly<Partial<Record<WareKey, ToolKey>>> = {
  wood: 'hand', limestone: 'hand', clay: 'hand', 'river-sand': 'hand', 'bog-iron': 'stone',
};

/** Abraum: Kein Kapitel verlangt ihn, er kommt auf Halden. */
export const SPOIL_WARES: readonly WareKey[] = ['soil'];

/** Waren, die es nur auf Farmen gibt. Sie sind ein Nebenweg: Kein Kapitel verlangt sie. */
export const FARM_WARES: readonly WareKey[] = ['eggs', 'milk', 'meat'];

/**
 * Gehört das Rezept zum Techbaum? Nicht dazu gehören entfallene Rezepte, die Albweide der Stufe 7, das alte Flugblatt ohne Tinte (die Druckerei
 * im Gelände nimmt das Rezept mit Papier und Tinte) und alles rund um die Farmen: ihre Quellen und die Rezepte mit Eiern
 * oder Milch. Sie sind ein zweiter Weg neben dem, den die Kapitel rechnen. Ebenso die Rezepte mit Abraum.
 */
export const inTree = (building: BuildingKey, recipe: Recipe): boolean =>
  !recipe.retired && !recipe.spoil && building !== 'hill-pasture' && !(building === 'print-shop' && recipe.inputs.length === 1)
  && !recipe.herd && !recipe.inputs.some(([ware]) => FARM_WARES.includes(WARES[ware]!.key as WareKey));

export interface Technique { name: string; chapter: number; wares: readonly WareKey[]; requires: readonly string[]; solves: string }

/** Technikbaum. Hängt nur an Kapiteln und Waren und sperrt noch nichts. */
export const TECH: readonly Technique[] = [
  { name: 'Handarbeit', chapter: 1, wares: [], requires: [], solves: 'Holz, Stein, Lehm selbst holen' },
  { name: 'Werkbank', chapter: 1, wares: ['wood'], requires: ['Handarbeit'], solves: 'erste Teile und Werkzeug' },
  { name: 'Steinwerkzeug', chapter: 1, wares: ['wood', 'limestone'], requires: ['Werkbank'], solves: 'schneller abbauen, auch Bohnerz' },
  { name: 'Sägewerk', chapter: 1, wares: ['wood'], requires: ['Werkbank'], solves: 'Bretter von selbst' },
  { name: 'Förderband (Holz)', chapter: 1, wares: ['board'], requires: ['Sägewerk'], solves: 'Tragen entfällt' },
  { name: 'Kalkofen', chapter: 2, wares: ['limestone', 'wood'], requires: ['Werkbank'], solves: 'Mörtel für feste Bauten' },
  { name: 'Göpel mit Esel', chapter: 2, wares: ['board'], requires: ['Werkbank'], solves: 'erste Kraft ohne Wasser' },
  { name: 'Steinbruch', chapter: 2, wares: ['board', 'wood'], requires: ['Förderband (Holz)'], solves: 'Berg abbauen' },
  { name: 'Meiler', chapter: 2, wares: ['wood'], requires: ['Werkbank'], solves: 'mehr Hitze' },
  { name: 'Wasserrad und Graben', chapter: 3, wares: ['board', 'wooden-gear'], requires: ['Steinbruch'], solves: 'große Kraft' },
  { name: 'Halde und Einebnen', chapter: 3, wares: ['board'], requires: ['Steinbruch'], solves: 'neuer Baugrund' },
  { name: 'Holzgleis und Karren', chapter: 3, wares: ['board', 'rope'], requires: ['Förderband (Holz)'], solves: 'ferne Stoffe holen' },
  { name: 'Schmelzofen', chapter: 4, wares: ['ashlar', 'brick', 'charcoal'], requires: ['Meiler', 'Kalkofen', 'Holzgleis und Karren'], solves: 'Eisen' },
  { name: 'Bagger', chapter: 4, wares: ['iron', 'wooden-gear', 'rope'], requires: ['Schmelzofen', 'Wasserrad und Graben'], solves: 'große Erdmengen' },
  { name: 'Brücke', chapter: 5, wares: ['ashlar', 'brick', 'nails'], requires: ['Holzgleis und Karren'], solves: 'Karren über den Fluss' },
  { name: 'Glashütte', chapter: 5, wares: ['ashlar', 'nails'], requires: ['Schmelzofen', 'Holzgleis und Karren'], solves: 'Fenster' },
  { name: 'Stangenkunst', chapter: 5, wares: ['iron', 'board'], requires: ['Wasserrad und Graben', 'Schmelzofen'], solves: 'Kraft den Hang hinauf' },
  { name: 'Buchdruckerei', chapter: 6, wares: ['brick', 'glass', 'nails'], requires: ['Glashütte'], solves: 'Baupläne und Falten' },
  { name: 'Stauweiher', chapter: 7, wares: ['ashlar', 'mortar'], requires: ['Bagger', 'Wasserrad und Graben'], solves: 'gespeicherte Kraft' },
  { name: 'Eisenbahn mit Dampf', chapter: 8, wares: ['rail', 'sleeper', 'gravel', 'drive-belt'], requires: ['Bagger', 'Buchdruckerei', 'Holzgleis und Karren'], solves: 'Güter in Mengen' },
];
