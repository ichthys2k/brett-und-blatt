/**
 * Waren, Gebäude, Rezepte und Werkorte als Daten. Nummern werden nie neu vergeben:
 * Neues kommt nur hinten an, Entfallenes bleibt für alte Fabriken stehen.
 * Alle Zahlen sind Startwerte für den Prüfstand.
 */
import type { Amount, BuildingKind, BuildingType, DriveSpec, Recipe, SiteSpec, WareId } from './types';

/** Bei jeder Änderung an Waren, Gebäuden oder Rezepten erhöhen. */
export const CATALOG_VERSION = 16;

const WARE_LIST = [
  ['grain', 'Korn'], ['water', 'Wasser'], ['wood', 'Holz'], ['clay', 'Lehm'],
  ['rags', 'Lumpen'], ['wool', 'Wolle'], ['salt', 'Salz'], ['madder', 'Krapp'],
  ['flour', 'Mehl'], ['dough', 'Teig'], ['mutschel', 'Mutschel'], ['raw-jug', 'Rohkrug'],
  ['jug', 'Krug'], ['yarn', 'Garn'], ['cloth', 'Tuch'], ['red-cloth', 'rotes Tuch'],
  ['paper', 'Papier'], ['leaflet', 'Flugblatt'], ['brick', 'Ziegel'], ['board', 'Brett'],
  ['game-board', 'Spielbrett'], ['figure', 'Spielfigur'], ['pouch', 'Beutel'], ['game-box', 'Spielekiste'],
  // Techbaum für das Gelände (B2, Schritt 4), nirgends angeboten. Kapitel und Herkunft stehen in `techbaum.ts`.
  ['limestone', 'Kalkstein'], ['river-sand', 'Flusssand'], ['flax', 'Flachs'], ['bog-iron', 'Bohnerz'],
  ['hides', 'Häute'], ['quartz-sand', 'Quarzsand'], ['copper-ore', 'Kupfererz'], ['oil-shale', 'Ölschiefer'],
  ['resin', 'Harz'], ['charcoal', 'Holzkohle'], ['quicklime', 'Branntkalk'], ['mortar', 'Mörtel'],
  ['ashlar', 'Quader'], ['rope', 'Seil'], ['wooden-gear', 'Zahnrad (Holz)'], ['iron', 'Eisen'],
  ['nails', 'Nägel'], ['tool', 'Werkzeug'], ['potash', 'Pottasche'], ['glass', 'Glas'],
  ['copper', 'Kupfer'], ['leather', 'Leder'], ['iron-gear', 'Zahnrad (Eisen)'], ['bell', 'Glocke'],
  ['oil', 'Öl'], ['ink', 'Tinte'], ['book', 'Buch'], ['beam', 'Balken'],
  ['gravel', 'Schotter'], ['rail', 'Schiene'], ['sleeper', 'Schwelle'], ['bamboo', 'Bambus'],
  ['scaffold', 'Gerüst'], ['rubber', 'Kautschuk'], ['drive-belt', 'Riemen'],
  // Farmen (L2), nirgends angeboten.
  ['eggs', 'Eier'], ['milk', 'Milch'], ['meat', 'Fleisch'],
  // Abraum (D6): fällt bei Steinbruch, Kiesbank und Erzgrube mit an und kommt auf Halden.
  ['soil', 'Erde'],
] as const;

export type WareKey = (typeof WARE_LIST)[number][0];
export interface Ware { id: WareId; key: WareKey; name: string }
export const WARES: readonly Ware[] = WARE_LIST.map(([key, name], id) => ({ id, key, name }));
export const WARE = Object.fromEntries(WARES.map((w) => [w.key, w.id])) as Record<WareKey, WareId>;

const amounts = (list: Partial<Record<WareKey, number>>): Amount[] =>
  (Object.entries(list) as [WareKey, number][]).map(([key, n]) => [WARE[key], n] as const);

/** Werkstätten der Stufen kosten Bretter. Ihre Quellen, Bahnen und Weichen sind kostenlos. Die Preise des Techbaums stehen in `techbaum.ts`. */
const WORKSHOP_COST = amounts({ board: 10 });

/**
 * Grundfläche: Quellen, Werkstätten, Lager und Ziele 2 × 2 Felder, Weichen 1 × 1, Werkhof 3 × 3.
 * Mit 2 × 2 passt die Mutschelkette noch auf das Brett der Tüftelwerkstatt (8 × 10), und ein voller
 * Werkort ist zu rund 63 Prozent bebaut.
 */
const SIZES: Record<BuildingKind, number> = { machine: 2, router: 1, sorter: 1, store: 2, yard: 3, target: 2, wheel: 2, shaft: 1, drive: 2, rod: 1, channel: 1, pond: 4, tip: 2, scoop: 2, fence: 1 };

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
  // Wasser und Kraft im Gelände (B2, Schritt 2), nirgends angeboten. Der Techbaum nennt je Technik nur die Waren, keine Mengen:
  // Die Mengen sind Vorschläge. Tretrad, Windrad und Wassergraben nennt er nicht, sie kosten nichts.
  ['treadwheel', 'Tretrad', 'drive'], ['horse-gin', 'Göpel', 'drive', amounts({ board: 10 })],
  ['undershot-wheel', 'Unterschlächtiges Wasserrad', 'drive', amounts({ board: 10, 'wooden-gear': 4 })], ['overshot-wheel', 'Oberschlächtiges Wasserrad', 'drive', amounts({ board: 20, 'wooden-gear': 4 })],
  ['windmill', 'Windrad', 'drive'], ['flatrod', 'Stangenkunst', 'rod', amounts({ board: 2, iron: 1 })],
  ['channel', 'Wassergraben', 'channel'], ['mill-pond', 'Stauweiher', 'pond', amounts({ ashlar: 20, mortar: 20 })],
  // Quellen und Werkstätten des Techbaums (B2, Schritt 4) mit seinen Baukosten.
  ['quarry', 'Steinbruch', 'machine', amounts({ wood: 20 })],
  ['gravel-bank', 'Kiesbank', 'machine', amounts({ board: 10, limestone: 10 })],
  ['flax-field', 'Flachsfeld', 'machine', amounts({ board: 10, ashlar: 8 })],
  ['ore-mine', 'Erzgrube', 'machine', amounts({ board: 20, rope: 4 })],
  ['ranch', 'Weidehof', 'machine', amounts({ ashlar: 10, brick: 20, nails: 16, tool: 2 })],
  ['trading-post', 'Handelsposten', 'machine', amounts({ ashlar: 10, brick: 20, nails: 16, tool: 2 })],
  ['shale-quarry', 'Schieferbruch', 'machine', amounts({ brick: 30, nails: 16, glass: 6 })],
  ['charcoal-pile', 'Meiler', 'machine', amounts({ board: 10, limestone: 10 })],
  ['lime-kiln', 'Kalkofen', 'machine', amounts({ board: 10, limestone: 10 })],
  ['mortar-hut', 'Mischhütte', 'machine', amounts({ board: 10, limestone: 10 })],
  ['stonemason', 'Steinmetz', 'machine', amounts({ board: 10, limestone: 20 })],
  ['ropery', 'Seilerei', 'machine', amounts({ board: 10, ashlar: 8 })],
  ['wheelwright', 'Stellmacher', 'machine', amounts({ board: 10, ashlar: 8 })],
  ['furnace', 'Schmelzofen', 'machine', amounts({ ashlar: 30, brick: 60 })],
  ['nail-forge', 'Nagelschmiede', 'machine', amounts({ brick: 20, iron: 5 })],
  ['smithy', 'Schmiede', 'machine', amounts({ brick: 20, iron: 10 })],
  ['ash-house', 'Aschehaus', 'machine', amounts({ ashlar: 10, brick: 20, nails: 16, tool: 2 })],
  ['glassworks', 'Glashütte', 'machine', amounts({ ashlar: 10, brick: 20, nails: 16, tool: 2 })],
  ['copper-works', 'Kupferhütte', 'machine', amounts({ ashlar: 10, brick: 20, nails: 16, tool: 2 })],
  ['tannery', 'Gerberei', 'machine', amounts({ ashlar: 10, brick: 20, nails: 16, tool: 2 })],
  ['gear-forge', 'Zahnschmiede', 'machine', amounts({ brick: 20, iron: 10 })],
  ['foundry', 'Gießhaus', 'machine', amounts({ ashlar: 10, brick: 20, nails: 16, tool: 2 })],
  ['retort', 'Schwelofen', 'machine', amounts({ brick: 30, nails: 16, glass: 6 })],
  ['ink-kitchen', 'Tintenküche', 'machine', amounts({ brick: 30, nails: 16, glass: 6 })],
  ['book-press', 'Buchdruckerei', 'machine', amounts({ brick: 30, nails: 16, glass: 6 })],
  ['carpentry', 'Zimmerei', 'machine', amounts({ brick: 20, nails: 20 })],
  ['crusher', 'Brecher', 'machine', amounts({ brick: 30, beam: 10, 'iron-gear': 4 })],
  ['rolling-mill', 'Walzwerk', 'machine', amounts({ brick: 30, beam: 10, 'iron-gear': 4 })],
  ['sleeper-works', 'Schwellenwerk', 'machine', amounts({ brick: 30, beam: 10, 'iron-gear': 4 })],
  ['scaffold-works', 'Gerüstbau', 'machine', amounts({ brick: 30, beam: 10, 'iron-gear': 2 })],
  ['belt-maker', 'Riemenmacher', 'machine', amounts({ brick: 30, beam: 10, 'iron-gear': 4 })],
  // Halteplätze der Linien (T1): Lager, deren Träger die Werkstätten in der Nähe bedienen.
  ['stack-yard', 'Stapelplatz', 'store', amounts({ board: 10, limestone: 10 })],
  ['warehouse', 'Lagerhaus', 'store', amounts({ board: 20, ashlar: 10 })],
  ['landing', 'Anleger', 'store', amounts({ board: 20, ashlar: 10 })],
  // Farmen (L2): Zäune und Äcker legt man von Hand an (`packages/farmen`). Hier steht nur, was daraus liefert.
  ['farm-field', 'Bestellter Acker', 'machine', amounts({ wood: 10 })],
  ['hen-run', 'Hühnerhof', 'machine', amounts({ wood: 10 })],
  ['sheep-pen', 'Schafgehege', 'machine', amounts({ board: 10 })],
  ['goat-pen', 'Ziegengehege', 'machine', amounts({ wood: 10 })],
  ['cow-pen', 'Kuhgehege', 'machine', amounts({ board: 10 })],
  // Der Sand der Wüste ist Quarzsand (V1a): eine gewöhnliche Quelle dort, ohne Vorkommen, also unbegrenzt.
  ['sand-pit', 'Sandgrube', 'machine', amounts({ board: 10, limestone: 10 })],
  // Abraum (D6): Die Kippe nimmt Erde von der Bahn und schüttet sie auf die Halde neben ihr.
  ['tip', 'Kippe', 'tip', amounts({ wood: 10 })],
  // Halde abbauen: Der Erdlader lädt die Erde der Halde neben ihm wieder auf die Bahn.
  ['earth-loader', 'Erdlader', 'scoop', amounts({ wood: 10 })],
  // Greifenpost (T6): Zwischen zwei Horsten fliegt ein Greif. Die Glocke ruft ihn.
  ['griffin-roost', 'Greifenhorst', 'store', amounts({ ashlar: 20, rope: 4, bell: 1 })],
  // Höfe in der Fabrik: Aus Zäunen und Ackerstücken liest die Geländefabrik die Zahl der Tiere oder Felder (`farms.ts`).
  ['fence', 'Zaun', 'fence', amounts({ wood: 1 })],
  ['field-plot', 'Ackerstück', 'fence'],
  // Bänder über den Rand (E4): die beiden Enden eines Bands von Platz zu Platz. Sie entstehen nur beim Ziehen und kosten nichts.
  ['handover-out', 'Übergabe (Abgang)', 'store'], ['handover-in', 'Übergabe (Ankunft)', 'store'],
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
/** Ab diesem Eintrag gehört alles zum Gelände (Techbaum). Neues für die Stufen ohne Gelände braucht eine eigene Regel. */
const FIRST_TREE_BUILDING = BUILDING_LIST.findIndex(([key]) => key === 'quarry');

/** Lagergröße, Reichweite in Feldern und Takte je Trägergang. Startwerte. */
const STOPS: Partial<Record<BuildingKey, { capacity: number; reach: number; period: number }>> = {
  'stack-yard': { capacity: 100, reach: 3, period: 20 },
  warehouse: { capacity: 400, reach: 5, period: 10 },
  landing: { capacity: 200, reach: 3, period: 10 },
  'griffin-roost': { capacity: 100, reach: 3, period: 10 },
};

/** Kleines Lager von einem Feld: Es puffert nur, was auf das nächste Fahrzeug des Bands wartet. */
const HANDOVER = { capacity: 60, size: 1 };
const handover = (key: BuildingKey): boolean => key === 'handover-out' || key === 'handover-in';

export const BUILDINGS: readonly BuildingType[] = BUILDING_LIST.map((entry, id) => {
  const [key, name, kind] = entry;
  const { size = handover(key) ? HANDOVER.size : SIZES[kind], ...drive } = DRIVES[key] ?? {};
  return {
    id, key, name, kind, width: size, height: size, cost: entry[3] ?? [],
    ...(kind === 'store' ? (STOPS[key] ?? { capacity: handover(key) ? HANDOVER.capacity : 100 }) : {}),
    // Der Werkhof reicht Waren ohne Bahn weiter. Mehr davon würden das Bahnenlegen aushebeln.
    ...(kind === 'yard' ? { maxPerSite: 4 } : {}),
    ...('source' in drive ? { drive } : {}),
    ...(TERRAIN.includes(kind) || id >= FIRST_TREE_BUILDING ? { terrain: true as const } : {}),
  };
});
export const BUILDING = Object.fromEntries(BUILDINGS.map((b) => [b.key, b.id])) as Record<BuildingKey, number>;
/** Ein Ende eines Bands über den Rand. Im Kern ein Lager, für die Bedienung keines. */
export const isHandover = (type: Pick<BuildingType, 'id'>): boolean => type.id === BUILDING['handover-out'] || type.id === BUILDING['handover-in'];

type Goods = Partial<Record<WareKey, number>>;
/**
 * `retired`: entfallen. Bestehende Fabriken rechnen damit weiter, angeboten wird es nicht mehr. `spoil`: Das zweite Produkt ist
 * Abraum und fällt nur bei jedem vierten Arbeitsgang an.
 */
type RecipeRow = readonly [BuildingKey, Goods, Goods, seconds: number, mark?: 'retired' | 'spoil'];
const RECIPE_LIST: readonly RecipeRow[] = [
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
  // Techbaum (B2, Schritt 4).
  ['quarry', {}, { limestone: 1 }, 2],
  ['gravel-bank', {}, { 'river-sand': 1 }, 3],
  ['flax-field', {}, { flax: 1 }, 4],
  ['ore-mine', {}, { 'bog-iron': 1 }, 4],
  ['ranch', {}, { hides: 1 }, 8],
  // Entfallen mit V1a: Quarzsand kommt aus der Sandgrube in der Wüste.
  ['trading-post', {}, { 'quartz-sand': 1 }, 3, 'retired'],
  ['trading-post', {}, { 'copper-ore': 1 }, 4, 'retired'],
  ['shale-quarry', {}, { 'oil-shale': 1 }, 3],
  ['trading-post', {}, { resin: 1 }, 6, 'retired'],
  ['charcoal-pile', { wood: 3 }, { charcoal: 2 }, 12],
  ['lime-kiln', { limestone: 2, wood: 1 }, { quicklime: 1 }, 8],
  ['mortar-hut', { quicklime: 1, 'river-sand': 2, water: 1 }, { mortar: 3 }, 6],
  ['stonemason', { limestone: 2 }, { ashlar: 1 }, 6],
  ['ropery', { flax: 3 }, { rope: 1 }, 8],
  ['wheelwright', { board: 3 }, { 'wooden-gear': 1 }, 8],
  ['furnace', { 'bog-iron': 3, charcoal: 2, limestone: 1 }, { iron: 1 }, 12],
  ['nail-forge', { iron: 1 }, { nails: 8 }, 6],
  ['smithy', { iron: 1, wood: 1 }, { tool: 1 }, 10],
  ['ash-house', { wood: 4 }, { potash: 1 }, 10],
  ['glassworks', { 'quartz-sand': 1, 'river-sand': 2, potash: 1, charcoal: 2 }, { glass: 3 }, 15],
  ['copper-works', { 'copper-ore': 3, charcoal: 2 }, { copper: 1 }, 12],
  ['tannery', { hides: 1, salt: 1, wood: 1, water: 1 }, { leather: 1 }, 30],
  ['gear-forge', { iron: 2 }, { 'iron-gear': 1 }, 10],
  ['foundry', { copper: 20, charcoal: 10, clay: 10 }, { bell: 1 }, 300],
  ['retort', { 'oil-shale': 4, wood: 1 }, { oil: 1 }, 8],
  ['ink-kitchen', { oil: 1, resin: 1 }, { ink: 2 }, 8],
  ['book-press', { paper: 4, ink: 1, leather: 1 }, { book: 1 }, 20],
  ['carpentry', { wood: 3, nails: 2 }, { beam: 1 }, 8],
  ['crusher', { limestone: 1 }, { gravel: 1 }, 2],
  ['rolling-mill', { iron: 2 }, { rail: 1 }, 10],
  ['sleeper-works', { wood: 2, oil: 1 }, { sleeper: 2 }, 10],
  ['trading-post', {}, { bamboo: 1 }, 4, 'retired'],
  ['scaffold-works', { bamboo: 3, rope: 1 }, { scaffold: 1 }, 8],
  ['trading-post', {}, { rubber: 1 }, 6, 'retired'],
  ['belt-maker', { rubber: 2, cloth: 1 }, { 'drive-belt': 1 }, 10],
  // Flugblatt aus Papier und Tinte (Techbaum). Das alte Rezept ohne Tinte bleibt für bestehende Fabriken und ist die Vorgabe.
  ['print-shop', { paper: 4, ink: 1 }, { leaflet: 4 }, 16],
  // Verwendungen für Eier und Milch (L2). Die alten Rezepte bleiben die Vorgabe.
  ['oven', { dough: 2, eggs: 1, wood: 1 }, { mutschel: 3 }, 10],
  ['kneading-room', { flour: 2, milk: 1 }, { dough: 2 }, 4],
];
/**
 * Farmen (L2): Quellen, deren Takt sich durch die Zahl der Tiere oder Ackerfelder teilt. `seconds` gilt für eines, `most`
 * ist die Höchstzahl je Gebäude. Alle Zahlen sind Startwerte.
 */
const HERD_LIST: readonly (readonly [BuildingKey, Goods, seconds: number, most: number])[] = [
  ['farm-field', { grain: 1 }, 60, 64],
  ['farm-field', { flax: 1 }, 120, 64],
  ['farm-field', { madder: 1 }, 180, 64],
  ['hen-run', { eggs: 1 }, 120, 24],
  ['sheep-pen', { wool: 1 }, 60, 12],
  ['goat-pen', { milk: 1 }, 120, 12],
  ['cow-pen', { milk: 1 }, 60, 12],
  // Weidehof mit Herde: Häute und Fleisch als Ware. Ohne Herde bleibt sein altes Rezept die Vorgabe.
  ['ranch', { hides: 1, meat: 1 }, 240, 12],
];

/** Seit die Rezepte der Farmen feste Nummern haben, kommt Neues hierher: Die Nummer ist der Platz in der ganzen Reihe. */
const LATER_LIST: readonly RecipeRow[] = [
  ['sand-pit', {}, { 'quartz-sand': 1 }, 3],
  // Mit Abraum (D6): eigene Rezepte, die alten bleiben die Vorgabe. So macht keine bestehende Fabrik Erde.
  ['quarry', {}, { limestone: 1, soil: 1 }, 2, 'spoil'],
  ['gravel-bank', {}, { 'river-sand': 1, soil: 1 }, 3, 'spoil'],
  ['ore-mine', {}, { 'bog-iron': 1, soil: 1 }, 4, 'spoil'],
  // Handel mit den Fernländern (D8): Der Posten liefert gegen eine Mutschel je Stück. Die freien Rezepte oben sind entfallen.
  ['trading-post', { mutschel: 1 }, { 'copper-ore': 1 }, 4],
  ['trading-post', { mutschel: 1 }, { resin: 1 }, 6],
  ['trading-post', { mutschel: 1 }, { bamboo: 1 }, 4],
  ['trading-post', { mutschel: 1 }, { rubber: 1 }, 6],
  // Kupfermine in den Bambusbergen (V3): die Erzgrube auf einem Kupferlager. Bohnerz bleibt ihre Vorgabe.
  ['ore-mine', {}, { 'copper-ore': 1 }, 4],
];
const plain = ([building, inputs, outputs, seconds, mark]: RecipeRow) =>
  ({ building, inputs, outputs, seconds, herd: 0, retired: mark === 'retired', spoil: mark === 'spoil' });

export const RECIPES: readonly Recipe[] = [
  ...RECIPE_LIST.map(plain),
  ...HERD_LIST.map(([building, outputs, seconds, herd]) => ({ building, inputs: {}, outputs, seconds, herd, retired: false, spoil: false })),
  ...LATER_LIST.map(plain),
].map(({ building, inputs, outputs, seconds, herd, retired, spoil }, id) => ({
  id, building: BUILDING[building], inputs: amounts(inputs), outputs: amounts(outputs), ticks: seconds * 20,
  ...(herd ? { herd } : {}),
  ...(retired ? { retired: true as const } : {}),
  ...(spoil ? { spoil: 4 as const } : {}),
}));

/** Rezept, das ein Gebäude ohne eigene Wahl bekommt. */
export const defaultRecipe = (type: number): number => RECIPES.findIndex((r) => r.building === type && !r.retired);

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
