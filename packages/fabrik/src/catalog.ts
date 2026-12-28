/**
 * Waren, Gebäude, Rezepte und Werkorte als Daten. Nummern werden nie neu vergeben:
 * Neues kommt nur hinten an, Entfallenes bleibt für alte Fabriken stehen.
 * Alle Zahlen sind Startwerte für den Prüfstand.
 */
import type { Amount, BuildingKind, BuildingType, DriveSpec, Recipe, SiteSpec, WareId } from './types';

/** Bei jeder Änderung an Waren, Gebäuden oder Rezepten erhöhen. */
export const CATALOG_VERSION = 5;

const WARE_LIST = [
  ['grain', 'Korn'], ['water', 'Wasser'], ['wood', 'Holz'], ['clay', 'Lehm'],
  ['rags', 'Lumpen'], ['wool', 'Wolle'], ['salt', 'Salz'], ['madder', 'Krapp'],
  ['flour', 'Mehl'], ['dough', 'Teig'], ['mutschel', 'Mutschel'], ['raw-jug', 'Rohkrug'],
  ['jug', 'Krug'], ['yarn', 'Garn'], ['cloth', 'Tuch'], ['red-cloth', 'rotes Tuch'],
  ['paper', 'Papier'], ['leaflet', 'Flugblatt'], ['brick', 'Ziegel'], ['board', 'Brett'],
  ['game-board', 'Spielbrett'], ['figure', 'Spielfigur'], ['pouch', 'Beutel'], ['game-box', 'Spielekiste'],
] as const;

export type WareKey = (typeof WARE_LIST)[number][0];
export interface Ware { id: WareId; key: WareKey; name: string }
export const WARES: readonly Ware[] = WARE_LIST.map(([key, name], id) => ({ id, key, name }));
export const WARE = Object.fromEntries(WARES.map((w) => [w.key, w.id])) as Record<WareKey, WareId>;

const amounts = (list: Partial<Record<WareKey, number>>): Amount[] =>
  (Object.entries(list) as [WareKey, number][]).map(([key, n]) => [WARE[key], n] as const);

/** Werkstätten kosten Bretter. Quellen, Bahnen und Weichen sind kostenlos. */
const WORKSHOP_COST = amounts({ board: 10 });

/**
 * Grundfläche: Quellen, Werkstätten, Lager und Ziele 2 × 2 Felder, Weichen 1 × 1, Werkhof 3 × 3.
 * Mit 2 × 2 passt die Mutschelkette noch auf das Brett der Tüftelwerkstatt (8 × 10), und ein voller
 * Werkort ist zu rund 63 Prozent bebaut.
 */
const SIZES: Record<BuildingKind, number> = { machine: 2, router: 1, sorter: 1, store: 2, yard: 3, target: 2, wheel: 2, shaft: 1, drive: 2, rod: 1, channel: 1, pond: 4 };

const BUILDING_LIST = [
  ['field', 'Acker', 'machine'], ['well', 'Brunnen', 'machine'], ['woodlot', 'Holzplatz', 'machine'],
  ['clay-pit', 'Lehmgrube', 'machine'], ['rag-collector', 'Lumpensammler', 'machine'],
  ['pasture', 'Schafweide', 'machine'], ['salt-spring', 'Salzquelle', 'machine'],
  ['madder-garden', 'Krappgarten', 'machine'],
  ['mill', 'Mühle', 'machine', WORKSHOP_COST], ['kneading-room', 'Knetstube', 'machine', WORKSHOP_COST],
  ['oven', 'Backofen', 'machine', WORKSHOP_COST], ['pottery', 'Töpferei', 'machine', WORKSHOP_COST],
  ['kiln', 'Brennofen', 'machine', WORKSHOP_COST], ['spinning-room', 'Spinnstube', 'machine', WORKSHOP_COST],
  ['loom', 'Webstuhl', 'machine', WORKSHOP_COST], ['dye-works', 'Färberei', 'machine', WORKSHOP_COST],
  ['paper-mill', 'Papiermühle', 'machine', WORKSHOP_COST], ['print-shop', 'Druckerei', 'machine', WORKSHOP_COST],
  ['brickworks', 'Ziegelei', 'machine', WORKSHOP_COST], ['sawmill', 'Sägewerk', 'machine', WORKSHOP_COST],
  ['joinery', 'Schreinerei', 'machine', WORKSHOP_COST], ['lathe', 'Drechselbank', 'machine', WORKSHOP_COST],
  ['sewing-room', 'Näherei', 'machine', WORKSHOP_COST], ['game-packer', 'Spielepackerei', 'machine', WORKSHOP_COST],
  ['splitter', 'Weiche', 'router'], ['merger', 'Zusammenführung', 'router'], ['sorter', 'Sortierweiche', 'sorter'],
  ['store', 'Lager', 'store'], ['yard', 'Werkhof', 'yard'], ['target', 'Ziel', 'target'],
  // Wasserkraft (A6): kostet nichts.
  ['water-wheel', 'Wasserrad', 'wheel'], ['shaft', 'Welle', 'shaft'],
  // Falten (A8): Rezept, Preis und Innenleben trägt jedes Haus selbst (`fold.ts`).
  ['folded', 'Gefaltetes Haus', 'machine'],
  // Eningen (Stufe 7): Die Weide an der Alb gibt dreimal so viel Wolle wie die Schafweide im Tal.
  ['hill-pasture', 'Albweide', 'machine'],
  // Wasser und Kraft im Gelände (B2, Schritt 2). Noch ohne Preis, nirgends angeboten.
  ['treadwheel', 'Tretrad', 'drive'], ['horse-gin', 'Göpel', 'drive'],
  ['undershot-wheel', 'Unterschlächtiges Wasserrad', 'drive'], ['overshot-wheel', 'Oberschlächtiges Wasserrad', 'drive'],
  ['windmill', 'Windrad', 'drive'], ['flatrod', 'Stangenkunst', 'rod'],
  ['channel', 'Wassergraben', 'channel'], ['mill-pond', 'Stauweiher', 'pond'],
] as const satisfies readonly (readonly [string, string, BuildingKind, (readonly Amount[])?])[];

export type BuildingKey = (typeof BUILDING_LIST)[number][0];

/** Kraftbedarf einer Werkstatt ohne eigene Angabe. */
export const WORKSHOP_LOAD = 2;

/** Antriebe und ihre Kraft: klein (ein bis zwei Werkstätten), mittel (vier), groß (bis zu zwölf). Startwerte für den Testspieler. */
const DRIVES: Partial<Record<BuildingKey, DriveSpec & { size?: number }>> = {
  treadwheel: { source: 'steady', points: 2 },
  // Der Esel läuft im Kreis, das braucht Platz.
  'horse-gin': { source: 'steady', points: 4, size: 4 },
  'undershot-wheel': { source: 'stream', points: 8, water: 4 },
  'overshot-wheel': { source: 'fall', points: 24, fall: 400 },
  windmill: { source: 'wind', points: 8, size: 3 },
};
const TERRAIN: readonly BuildingKind[] = ['drive', 'rod', 'channel', 'pond'];

export const BUILDINGS: readonly BuildingType[] = BUILDING_LIST.map((entry, id) => {
  const [key, name, kind] = entry;
  const { size = SIZES[kind], ...drive } = DRIVES[key] ?? {};
  return {
    id, key, name, kind, width: size, height: size, cost: entry[3] ?? [],
    ...(kind === 'store' ? { capacity: 100 } : {}),
    // Der Werkhof reicht Waren ohne Bahn weiter. Mehr davon würden das Bahnenlegen aushebeln.
    ...(kind === 'yard' ? { maxPerSite: 4 } : {}),
    ...('source' in drive ? { drive } : {}),
    ...(TERRAIN.includes(kind) ? { terrain: true as const } : {}),
  };
});
export const BUILDING = Object.fromEntries(BUILDINGS.map((b) => [b.key, b.id])) as Record<BuildingKey, number>;

type Goods = Partial<Record<WareKey, number>>;
const RECIPE_LIST: readonly (readonly [BuildingKey, Goods, Goods, seconds: number])[] = [
  ['field', {}, { grain: 1 }, 2],
  ['well', {}, { water: 1 }, 2],
  ['woodlot', {}, { wood: 1 }, 4],
  ['clay-pit', {}, { clay: 1 }, 3],
  ['rag-collector', {}, { rags: 1 }, 3],
  ['pasture', {}, { wool: 1 }, 6],
  ['salt-spring', {}, { salt: 1 }, 6],
  // Im Plan fehlt eine Quelle für Krapp. 10 je Minute reichen für eine Färberei (7,5).
  ['madder-garden', {}, { madder: 1 }, 6],
  ['mill', { grain: 2 }, { flour: 1 }, 4],
  ['kneading-room', { flour: 2, water: 1 }, { dough: 1 }, 4],
  ['oven', { dough: 2, wood: 1 }, { mutschel: 2 }, 10],
  ['pottery', { clay: 2 }, { 'raw-jug': 1 }, 6],
  ['kiln', { 'raw-jug': 2, wood: 1 }, { jug: 2 }, 12],
  ['spinning-room', { wool: 1 }, { yarn: 2 }, 6],
  ['loom', { yarn: 4 }, { cloth: 1 }, 8],
  ['dye-works', { cloth: 1, madder: 1 }, { 'red-cloth': 1 }, 8],
  ['paper-mill', { rags: 2, water: 1 }, { paper: 2 }, 6],
  ['print-shop', { paper: 1 }, { leaflet: 1 }, 4],
  ['brickworks', { clay: 3, wood: 1 }, { brick: 3 }, 9],
  ['sawmill', { wood: 1 }, { board: 2 }, 4],
  ['joinery', { board: 3 }, { 'game-board': 1 }, 6],
  ['lathe', { board: 1 }, { figure: 2 }, 3],
  ['sewing-room', { cloth: 1 }, { pouch: 2 }, 4],
  ['game-packer', { 'game-board': 1, figure: 4, pouch: 1 }, { 'game-box': 1 }, 12],
  ['hill-pasture', {}, { wool: 1 }, 2],
];
export const RECIPES: readonly Recipe[] = RECIPE_LIST.map(([building, inputs, outputs, seconds], id) => ({
  id, building: BUILDING[building], inputs: amounts(inputs), outputs: amounts(outputs), ticks: seconds * 20,
}));

/** Rezept, das ein Gebäude ohne eigene Wahl bekommt. */
export const defaultRecipe = (type: number): number => RECIPES.findIndex((r) => r.building === type);

const workSite = (id: number, key: string, name: string): SiteSpec => ({
  id, key, name, width: 128, height: 128, maxMachines: 600, maxBelts: 8000, stockLimit: 500, charged: true,
});
/** Die vier Werkorte. Maße gelten, solange das neue Gelände nichts anderes vorgibt. */
export const WORK_SITES: readonly SiteSpec[] = [
  workSite(1, 'pfullingen', 'Pfullingen'), workSite(2, 'eningen', 'Eningen'),
  workSite(3, 'mittelstadt', 'Mittelstadt'), workSite(4, 'lichtenstein', 'Lichtenstein'),
];

/** Leere Mengen, je Eintrag des Rezepts eine. */
export const emptyAmounts = (list: readonly Amount[] = []): number[] => list.map(() => 0);
