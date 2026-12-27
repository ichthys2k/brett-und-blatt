import {
  BLOCK_AIR,
  BLOCK_BAND_NORD,
  BLOCK_BAND_OST,
  BLOCK_BAND_SUED,
  BLOCK_BAND_WEST,
  BLOCK_BRICK,
  BLOCK_COBBLE,
  BLOCK_GLASS,
  BLOCK_ORE,
  BLOCK_DIRT,
  BLOCK_EIS,
  BLOCK_GRASS,
  BLOCK_HALF_TIMBER,
  BLOCK_LEAF,
  BLOCK_LEITER,
  BLOCK_PILZ,
  BLOCK_PLANKS,
  BLOCK_ROOF,
  BLOCK_SAND,
  BLOCK_SNOW,
  BLOCK_STONE,
  BLOCK_WATER,
  BLOCK_WERKBANK,
  BLOCK_BRENNOFEN,
  BLOCK_BACKOFEN,
  BLOCK_LEUCHTSTEIN,
  BLOCK_GLUEHPILZ,
  BLOCK_WOOD,
  BLOCK_HALBSTUFE_PLANKEN,
  BLOCK_TREPPE_PLANKEN,
  BLOCK_HALBSTUFE_PFLASTER,
  BLOCK_TREPPE_PFLASTER,
  BLOCK_HALBSTUFE_DUNKELHOLZ,
  BLOCK_TREPPE_DUNKELHOLZ,
  BLOCK_HALBSTUFE_BACKSTEIN,
  BLOCK_TREPPE_BACKSTEIN,
  BLOCK_ZAUN_HOLZ,
  BLOCK_ZAUNTOR_HOLZ,
  BLOCK_TUER_HOLZ,
  BLOCK_FALLTUER_HOLZ,
  BLOCK_KISTE,
  BLOCK_KAKTUS,
  BLOCK_KERZE,
  BLOCK_SCHILD,
} from '@brett-und-blatt/welt3d/light';
import { isKisteItem } from './kisten';
import {
  applyIntent,
  beutelToContainer,
  canCraft as hudCanCraft,
  containerToBeutel,
  type HudIntent,
  type RecipeDef,
} from '@brett-und-blatt/hud/light';
import { recipeUnlocked } from './bauplaene';
import { BEUTEL_ID, KLOETZCHEN_HUD, KLOETZCHEN_ITEMS, KLOETZCHEN_RECIPES, type ItemKey } from './hud';
import { STATION_WERKBANK, STATION_WERKBANK_2, isGearKey, isToolKey, isWearKey, wearOwned, BUCKET_ITEMS, toolFactor, toolFitsBlock, wearAfterSwing, WEAR_MAX as WEAR_CAP, type ToolKey, type WearKey, type WearMap } from './werkzeug';

export { autoTool, autoToolEnabled, isToolKey, stationsAround, toolFactor, toolGroupOf, toolLabel, toolName, wearStageOf, TOOL_KEYS, type ToolKey } from './werkzeug';

/*
 * Spielkreislauf für Klötzchenland (#1637): Schürfen im Rhythmus (Schläge, Risse, Splitter),
 * Funde im Beutel, kleine Rezepte und ein Ziel in drei Schritten.
 * Reine Logik ohne three, React und DOM; die Oberfläche zeigt sie nur an.
 * Zufall nur über einen Hash der Blockposition – keine versteckten Zufallsquellen.
 * Seit H0 des HUD-Vorhabens (#1803) rechnen Beutel, Basteln und Setzen über `@brett-und-blatt/hud/light`
 * (`applyIntent` mit `grant`, `craft`, `consume`); `Beutel` bleibt der Typ dieser Hülle.
 */

/**
 * Echte eigene Aktionen, die die Welt nach außen meldet (#1668): ein Block abgebaut, ein Block gesetzt,
 * ein Rezept gebastelt. Nur Namen, nie je Frame; die Welt kennt kein Quest-Paket, die Web-App übersetzt.
 */
export type KloetzchenGameEvent = 'mined' | 'placed' | 'crafted';

/**
 * Name eines Ereignisses mit Zusatz, z. B. `mined:stein` oder `crafted:spitzhacke-holz` (#1841). Ein Ziel mit dem Namen
 * `mined` zählt alle `mined:…` mit (Präfix-Vergleich in `goalMatches` des Questpakets).
 */
export function gameEventName(kind: KloetzchenGameEvent, detail?: string | null): string {
  return detail ? `${kind}:${detail}` : kind;
}

/** Zeit zwischen zwei Schlägen bei gehaltener Taste (Sekunden). */
export const SWING_INTERVAL = 0.32;
/** Kraft eines Schlags; ein Block braucht `hardness / SWING_INTERVAL` Schläge. */
export const SWING_POWER = SWING_INTERVAL;
/** Kurze Pause nach jedem gebrochenen Block, damit man sich beim Halten nicht versehentlich durchgräbt (Sekunden). */
export const BREAK_PAUSE = 0.15;
/** Nach so langer Pause „heilt“ der Riss wieder (Sekunden). */
export const CRACK_HEAL_AFTER = 1.2;
/** Anzahl sichtbarer Rissstufen (0 = kein Riss). */
export const CRACK_STAGES = 10;

export type { ItemKey } from './hud';

/** Namen der Fundstücke (aus der Gegenstandstabelle der HudSpec, `src/hud.ts`). */
export const ITEM_NAMES: Readonly<Record<ItemKey, string>> = Object.fromEntries(KLOETZCHEN_ITEMS.map((i) => [i.id, i.name])) as Record<ItemKey, string>;

export const ITEM_KEYS: ItemKey[] = KLOETZCHEN_ITEMS.map((i) => i.id);

/** Härte in Sekunden bei bloßer Hand; `Infinity` = nicht schürfbar. */
const HARDNESS: Readonly<Record<number, number>> = {
  [BLOCK_GRASS]: 0.6,
  [BLOCK_DIRT]: 0.6,
  [BLOCK_STONE]: 1.9,
  [BLOCK_WOOD]: 1.3,
  [BLOCK_COBBLE]: 1.9,
  [BLOCK_HALF_TIMBER]: 1.0,
  [BLOCK_ROOF]: 1.0,
  [BLOCK_LEAF]: 0.3,
  [BLOCK_SAND]: 0.35,
  [BLOCK_SNOW]: 0.3,
  [BLOCK_PLANKS]: 1.0,
  [BLOCK_BRICK]: 1.6,
  [BLOCK_GLASS]: 0.4,
  [BLOCK_ORE]: 2.6,
  [BLOCK_EIS]: 0.5,
  [BLOCK_PILZ]: 0.5,
  [BLOCK_BAND_OST]: 0.8,
  [BLOCK_BAND_WEST]: 0.8,
  [BLOCK_BAND_SUED]: 0.8,
  [BLOCK_BAND_NORD]: 0.8,
  [BLOCK_LEITER]: 0.6,
  [BLOCK_WERKBANK]: 1.2,
  [BLOCK_BRENNOFEN]: 1.5,
  [BLOCK_BACKOFEN]: 1.5,
  [BLOCK_LEUCHTSTEIN]: 0.8,
  [BLOCK_GLUEHPILZ]: 0.5,
  // Formblöcke (#1843): etwas leichter als ihr ganzer Block
  [BLOCK_HALBSTUFE_PLANKEN]: 0.7,
  [BLOCK_TREPPE_PLANKEN]: 0.9,
  [BLOCK_HALBSTUFE_PFLASTER]: 1.2,
  [BLOCK_TREPPE_PFLASTER]: 1.6,
  [BLOCK_HALBSTUFE_DUNKELHOLZ]: 0.7,
  [BLOCK_TREPPE_DUNKELHOLZ]: 0.9,
  [BLOCK_HALBSTUFE_BACKSTEIN]: 1.1,
  [BLOCK_TREPPE_BACKSTEIN]: 1.4,
  [BLOCK_ZAUN_HOLZ]: 0.7,
  [BLOCK_ZAUNTOR_HOLZ]: 0.7,
  [BLOCK_TUER_HOLZ]: 0.8,
  [BLOCK_FALLTUER_HOLZ]: 0.7,
  [BLOCK_KISTE]: 0.9,
  [BLOCK_KAKTUS]: 0.4,
  [BLOCK_KERZE]: 0.5,
  [BLOCK_SCHILD]: 0.7,
  [BLOCK_WATER]: Number.POSITIVE_INFINITY,
  [BLOCK_AIR]: Number.POSITIVE_INFINITY,
};

export function hardnessOf(blockId: number): number {
  return HARDNESS[blockId] ?? Number.POSITIVE_INFINITY;
}

export function isMineable(blockId: number): boolean {
  return Number.isFinite(hardnessOf(blockId));
}

/** Kraft eines Schlags mit dem Werkzeug (`null` = Hand): Hand-Kraft mal Stufenfaktor, nur bei passender Blockgruppe (#1841). */
export function miningPower(tool: ToolKey | null | undefined, blockId: number): number {
  return SWING_POWER * toolFactor(tool, blockId);
}

/** Wie viele Schläge ein Block braucht (mit Werkzeug oder bloßer Hand). */
export function swingsNeeded(blockId: number, tool?: ToolKey | null): number {
  const h = hardnessOf(blockId);
  return Number.isFinite(h) ? Math.max(1, Math.ceil(h / miningPower(tool, blockId) - 1e-9)) : Number.POSITIVE_INFINITY;
}

/** Block-ID → Fundstück für das, was beim Abbauen übrig bleibt. */
const BLOCK_ITEM: Readonly<Record<number, ItemKey>> = {
  [BLOCK_GRASS]: 'erde',
  [BLOCK_DIRT]: 'erde',
  [BLOCK_STONE]: 'pflaster',
  [BLOCK_WOOD]: 'holz',
  [BLOCK_COBBLE]: 'pflaster',
  [BLOCK_HALF_TIMBER]: 'fachwerk',
  [BLOCK_ROOF]: 'dachziegel',
  [BLOCK_LEAF]: 'laub',
  [BLOCK_SAND]: 'sand',
  [BLOCK_SNOW]: 'schnee',
  [BLOCK_PLANKS]: 'planken',
  [BLOCK_BRICK]: 'backstein',
  [BLOCK_GLASS]: 'glas',
  [BLOCK_ORE]: 'erz',
  [BLOCK_EIS]: 'eis',
  [BLOCK_PILZ]: 'pilz',
  [BLOCK_BAND_OST]: 'band',
  [BLOCK_BAND_WEST]: 'band',
  [BLOCK_BAND_SUED]: 'band',
  [BLOCK_BAND_NORD]: 'band',
  [BLOCK_LEITER]: 'leiter',
  [BLOCK_WERKBANK]: 'werkbank',
  [BLOCK_BRENNOFEN]: 'brennofen',
  [BLOCK_BACKOFEN]: 'backofen',
  [BLOCK_LEUCHTSTEIN]: 'leuchtstein',
  [BLOCK_GLUEHPILZ]: 'gluehpilz',
  [BLOCK_HALBSTUFE_PLANKEN]: 'halbstufe-planken',
  [BLOCK_TREPPE_PLANKEN]: 'treppe-planken',
  [BLOCK_HALBSTUFE_PFLASTER]: 'halbstufe-pflaster',
  [BLOCK_TREPPE_PFLASTER]: 'treppe-pflaster',
  [BLOCK_HALBSTUFE_DUNKELHOLZ]: 'halbstufe-dunkelholz',
  [BLOCK_TREPPE_DUNKELHOLZ]: 'treppe-dunkelholz',
  [BLOCK_HALBSTUFE_BACKSTEIN]: 'halbstufe-backstein',
  [BLOCK_TREPPE_BACKSTEIN]: 'treppe-backstein',
  [BLOCK_ZAUN_HOLZ]: 'zaun-holz',
  [BLOCK_ZAUNTOR_HOLZ]: 'zauntor-holz',
  [BLOCK_TUER_HOLZ]: 'tuer-holz',
  [BLOCK_FALLTUER_HOLZ]: 'falltuer-holz',
  [BLOCK_KISTE]: 'kiste',
  [BLOCK_KAKTUS]: 'kaktus',
  [BLOCK_KERZE]: 'kerze',
  [BLOCK_SCHILD]: 'schild',
};

/** Fundstück → Block-ID zum Setzen. */
export const ITEM_BLOCK: Readonly<Partial<Record<ItemKey, number>>> = {
  gras: BLOCK_GRASS,
  erde: BLOCK_DIRT,
  stein: BLOCK_STONE,
  holz: BLOCK_WOOD,
  pflaster: BLOCK_COBBLE,
  fachwerk: BLOCK_HALF_TIMBER,
  dachziegel: BLOCK_ROOF,
  laub: BLOCK_LEAF,
  sand: BLOCK_SAND,
  schnee: BLOCK_SNOW,
  planken: BLOCK_PLANKS,
  backstein: BLOCK_BRICK,
  glas: BLOCK_GLASS,
  erz: BLOCK_ORE,
  eis: BLOCK_EIS,
  pilz: BLOCK_PILZ,
  band: BLOCK_BAND_OST,
  leiter: BLOCK_LEITER,
  werkbank: BLOCK_WERKBANK,
  brennofen: BLOCK_BRENNOFEN,
  backofen: BLOCK_BACKOFEN,
  leuchtstein: BLOCK_LEUCHTSTEIN,
  gluehpilz: BLOCK_GLUEHPILZ,
  'halbstufe-planken': BLOCK_HALBSTUFE_PLANKEN,
  'treppe-planken': BLOCK_TREPPE_PLANKEN,
  'halbstufe-pflaster': BLOCK_HALBSTUFE_PFLASTER,
  'treppe-pflaster': BLOCK_TREPPE_PFLASTER,
  'halbstufe-dunkelholz': BLOCK_HALBSTUFE_DUNKELHOLZ,
  'treppe-dunkelholz': BLOCK_TREPPE_DUNKELHOLZ,
  'halbstufe-backstein': BLOCK_HALBSTUFE_BACKSTEIN,
  'treppe-backstein': BLOCK_TREPPE_BACKSTEIN,
  'zaun-holz': BLOCK_ZAUN_HOLZ,
  'zauntor-holz': BLOCK_ZAUNTOR_HOLZ,
  'tuer-holz': BLOCK_TUER_HOLZ,
  'falltuer-holz': BLOCK_FALLTUER_HOLZ,
  kiste: BLOCK_KISTE,
  kaktus: BLOCK_KAKTUS,
  kerze: BLOCK_KERZE,
  schild: BLOCK_SCHILD,
};

/** Förderbänder laufen in Blickrichtung des Setzenden (`yaw`: vorwärts = (−sin, −cos)); alle anderen Blöcke bleiben unverändert. */
export function facingBlock(blockId: number, yaw: number): number {
  if (blockId !== BLOCK_BAND_OST) return blockId;
  const fx = -Math.sin(yaw);
  const fz = -Math.cos(yaw);
  if (Math.abs(fx) >= Math.abs(fz)) return fx >= 0 ? BLOCK_BAND_OST : BLOCK_BAND_WEST;
  return fz >= 0 ? BLOCK_BAND_SUED : BLOCK_BAND_NORD;
}

export function itemOfBlock(blockId: number): ItemKey | null {
  return BLOCK_ITEM[blockId] ?? null;
}

export function itemKeyOfBlock(blockId: number): ItemKey | null {
  for (const [key, id] of Object.entries(ITEM_BLOCK) as [ItemKey, number][]) {
    if (id === blockId) return key;
  }
  return null;
}

/** Deterministischer Hash aus Blockposition (0..1) für Bonusfunde. */
export function posHash(x: number, y: number, z: number): number {
  let h = (Math.imul(x | 0, 73856093) ^ Math.imul(y | 0, 19349663) ^ Math.imul(z | 0, 83492791)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 3266489909) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export interface Drop {
  item: ItemKey;
  count: number;
}

/** Funde beim Abbauen: Hauptfund plus Zweig aus dem Laub (jedes zweite Mal, per Positionshash); mit `ueberleben` (#2230) steckt dort manchmal auch eine Beere. */
export function dropsOf(blockId: number, pos: readonly [number, number, number], ueberleben = false): Drop[] {
  const main = itemOfBlock(blockId);
  if (!main) return [];
  const drops: Drop[] = [{ item: main, count: 1 }];
  if (blockId === BLOCK_LEAF && posHash(pos[0], pos[1], pos[2]) < 0.5) {
    drops.push({ item: 'zweig', count: 1 });
  }
  if (ueberleben && blockId === BLOCK_LEAF && posHash(pos[0] + 101, pos[1], pos[2] - 57) < 0.35) drops.push({ item: 'beere', count: 1 });
  return drops;
}

export type Beutel = Partial<Record<ItemKey, number>>;

export interface Recipe {
  id: string;
  name: string;
  needs: Beutel;
  makes: { item: ItemKey; count: number };
  /** Station, an der das Rezept geht (Werkbank in der Nähe); fehlt = überall. */
  station?: string;
}

export const RECIPES: readonly Recipe[] = KLOETZCHEN_RECIPES.map((r) => ({
  id: r.id,
  name: r.name,
  needs: Object.fromEntries(r.needs.map((n) => [n.item, n.count])) as Beutel,
  makes: { item: r.makes[0]!.item as ItemKey, count: r.makes[0]!.count },
  ...(r.station ? { station: r.station } : {}),
}));

function recipeDef(recipe: Recipe): RecipeDef {
  return {
    id: recipe.id,
    name: recipe.name,
    needs: (Object.entries(recipe.needs) as [ItemKey, number][]).filter(([, n]) => n > 0).map(([item, count]) => ({ item, count })),
    makes: [recipe.makes],
    ...(recipe.station ? { station: recipe.station } : {}),
  };
}

/** Wendet einen Zugvorschlag auf den Beutel an (über den HUD-Kern); `null`, wenn er abgelehnt wird. Arten mit 0 bleiben stehen. */
function viaHud(beutel: Beutel, intent: HudIntent, stations: readonly string[] = []): Beutel | null {
  const spec = KLOETZCHEN_HUD;
  const result = applyIntent({ [BEUTEL_ID]: beutelToContainer(beutel, spec.items) }, spec.items, spec, { seq: 0, by: 'ich', base: {}, intent }, { stations });
  return result.ok ? (containerToBeutel(result.containers[BEUTEL_ID]!, beutel) as Beutel) : null;
}

export interface MiningState {
  /** Schlüssel des Ziels (`x,y,z`) oder `null`, wenn nichts bearbeitet wird. */
  key: string | null;
  blockId: number;
  /** 0..1 */
  progress: number;
  cooldown: number;
  idle: number;
  /** Restzeit der Pause nach einem Bruch; so lange wird nicht zugeschlagen. */
  pause?: number;
}

export interface KreislaufState {
  mining: MiningState;
  beutel: Beutel;
  /** Insgesamt gesammelte Funde (für das Ziel). */
  gesammelt: Beutel;
  /** Hergestellte Stücke je Fundstück. */
  gebastelt: Beutel;
  /** Gesetzte Blöcke je Fundstück. */
  gesetzt: Beutel;
  /** Schläge je Werkzeug, nur zur Anzeige der Abnutzung (nie ein Verlust); die Werkbank setzt sie zurück. */
  abnutzung: WearMap;
}

export function createKreislaufState(): KreislaufState {
  return { mining: idleMining(), beutel: {}, gesammelt: {}, gebastelt: {}, gesetzt: {}, abnutzung: {} };
}

function idleMining(): MiningState {
  return { key: null, blockId: BLOCK_AIR, progress: 0, cooldown: 0, idle: 0 };
}

export function targetKey(pos: readonly [number, number, number]): string {
  return `${pos[0]},${pos[1]},${pos[2]}`;
}

export interface MiningInput {
  /** Anvisierter Block oder `null`. */
  target: { key: string; blockId: number } | null;
  /** Gehaltenes Werkzeug (`null`/fehlt = Hand); wirkt nur bei passender Blockgruppe. */
  tool?: ToolKey | null;
  /** Taste/Knopf gehalten. */
  held: boolean;
  /** Einzelner Tipp (Touch-Knopf, Klick). */
  tap: boolean;
}

export interface MiningResult {
  mining: MiningState;
  /** In diesem Schritt wurde zugeschlagen. */
  swung: boolean;
  /** Der Block ist durch diesen Schlag gebrochen. */
  broken: boolean;
  /** 0..CRACK_STAGES-1; 0 = kein Riss. */
  crackStage: number;
  /** Das Werkzeug, das bei diesem Schlag geholfen hat (nutzt sich dabei ab); sonst `null`. */
  toolUsed?: ToolKey | null;
}

export function crackStageOf(progress: number): number {
  if (!(progress > 0)) return 0;
  return Math.min(CRACK_STAGES - 1, Math.max(1, Math.floor(progress * CRACK_STAGES)));
}

/** Ein Schritt des Schürf-Rhythmus. Rein: gibt einen neuen Zustand zurück. */
export function stepMining(prev: MiningState, input: MiningInput, dt: number): MiningResult {
  const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.25) : 0;
  const { target } = input;
  const wants = input.held || input.tap;

  const pause = (prev.pause ?? 0) - safeDt;
  if (pause > 1e-9) return { mining: { ...prev, pause }, swung: false, broken: false, crackStage: 0 };
  if (prev.pause) prev = idleMining();

  if (!target || !isMineable(target.blockId)) {
    const idle = prev.idle + safeDt;
    const healed = idle > CRACK_HEAL_AFTER;
    const next: MiningState = healed
      ? idleMining()
      : { ...prev, cooldown: Math.max(0, prev.cooldown - safeDt), idle };
    return { mining: next, swung: false, broken: false, crackStage: crackStageOf(next.progress) };
  }

  let m: MiningState =
    prev.key === target.key && prev.blockId === target.blockId
      ? { ...prev, cooldown: Math.max(0, prev.cooldown - safeDt) }
      : { key: target.key, blockId: target.blockId, progress: 0, cooldown: 0, idle: 0 };

  if (!wants) {
    m.idle += safeDt;
    if (m.idle > CRACK_HEAL_AFTER) m = { ...m, progress: 0, idle: 0 };
    return { mining: m, swung: false, broken: false, crackStage: crackStageOf(m.progress) };
  }

  m.idle = 0;
  if (m.cooldown > 0) {
    return { mining: m, swung: false, broken: false, crackStage: crackStageOf(m.progress) };
  }

  const hardness = hardnessOf(target.blockId);
  const tool = input.tool && toolFitsBlock(input.tool, target.blockId) ? input.tool : null;
  const progress = Math.min(1, m.progress + miningPower(tool, target.blockId) / hardness);
  if (progress >= 1 - 1e-9) {
    return { mining: { ...idleMining(), pause: BREAK_PAUSE }, swung: true, broken: true, crackStage: 0, toolUsed: tool };
  }
  m = { ...m, progress, cooldown: SWING_INTERVAL };
  return { mining: m, swung: true, broken: false, crackStage: crackStageOf(progress), toolUsed: tool };
}

function addTo(b: Beutel, item: ItemKey, n: number): Beutel {
  return { ...b, [item]: (b[item] ?? 0) + n };
}

export function countOf(b: Beutel, item: ItemKey): number {
  return b[item] ?? 0;
}

/**
 * Fundstücke nach einem gebrochenen Block einsammeln (`grant`). Jeder Fund zählt fürs Ziel; in den Beutel kommt er, solange
 * dort Platz ist (bis 9999 je Art) – ein voller Platz lehnt nur diesen Fund ab, nie die anderen.
 */
export function collectDrops(state: KreislaufState, drops: readonly Drop[]): KreislaufState {
  let beutel = state.beutel;
  let gesammelt = state.gesammelt;
  for (const d of drops) {
    if (!(d.count > 0)) continue;
    beutel = viaHud(beutel, { type: 'grant', to: [BEUTEL_ID], stacks: [{ item: d.item, count: d.count }], reason: 'fund' }) ?? beutel;
    gesammelt = addTo(gesammelt, d.item, d.count);
  }
  return { ...state, beutel, gesammelt };
}

/** Ein Werkzeug hat man nur einmal; ein zweites zu basteln brächte nichts. */
function alreadyOwned(state: KreislaufState, recipe: Recipe): boolean {
  if (BUCKET_ITEMS.includes(recipe.makes.item)) return BUCKET_ITEMS.some((i) => countOf(state.beutel, i as ItemKey) > 0);
  return (isToolKey(recipe.makes.item) || isGearKey(recipe.makes.item)) && countOf(state.beutel, recipe.makes.item) > 0;
}

/** `stations`: Stationen in Reichweite (siehe `stationsAround`); Rezepte mit `station` gehen nur dort. */
export function canCraft(state: KreislaufState, recipe: Recipe, stations: readonly string[] = []): boolean {
  if (alreadyOwned(state, recipe) || !recipeUnlocked(state.gesammelt, recipe.id)) return false;
  return hudCanCraft({ [BEUTEL_ID]: beutelToContainer(state.beutel, KLOETZCHEN_ITEMS) }, [BEUTEL_ID], recipeDef(recipe), 1, stations);
}

/**
 * Bastelbuch (#1841): was einem Rezept noch fehlt, als Satzstücke für „Du brauchst: …“. Leer, wenn es geht. Nichts bleibt
 * versteckt: auch Rezepte, die man noch nicht kann, stehen mit ihren Zutaten da.
 */
export function missingOf(state: KreislaufState, recipe: Recipe, stations: readonly string[] = []): string[] {
  const out: string[] = [];
  for (const [item, n] of Object.entries(recipe.needs) as [ItemKey, number][]) {
    const lack = n - countOf(state.beutel, item);
    if (lack > 0) out.push(`${lack} ${ITEM_NAMES[item]}`);
  }
  if (recipe.station && !stations.includes(recipe.station)) {
    out.push(recipe.station === STATION_WERKBANK ? 'eine Werkbank in der Nähe' : `eine Werkbank der Stufe ${recipe.station === STATION_WERKBANK_2 ? 2 : 3} in der Nähe`);
  }
  return out;
}

/** Basteln im Beutel (`craft`, alles oder nichts); Rezepte mit Station nur mit passender Station in `stations`; `times` mehrmals auf einmal (Rezeptbuch, H4). */
export function craft(state: KreislaufState, recipeId: string, stations: readonly string[] = [], times = 1): KreislaufState | null {
  const recipe = RECIPES.find((r) => r.id === recipeId);
  if (!recipe || alreadyOwned(state, recipe) || !recipeUnlocked(state.gesammelt, recipe.id)) return null;
  const beutel = viaHud(state.beutel, { type: 'craft', recipe: recipe.id, times, from: [BEUTEL_ID], to: BEUTEL_ID }, stations);
  if (!beutel) return null;
  return { ...state, beutel, gebastelt: addTo(state.gebastelt, recipe.makes.item, recipe.makes.count * times) };
}

/** Beutel nach einem Umschlag mit der gemeinsamen Kiste (H4): zählt weder als Fund noch als gesetzt. */
export function withBeutel(state: KreislaufState, beutel: Beutel): KreislaufState {
  return { ...state, beutel };
}

/** Zurückgegebenes aus der Kiste in den Beutel legen (Rest beim Hineinlegen, Genommenes beim Herausnehmen). */
export function receiveIntoBeutel(state: KreislaufState, stacks: readonly { item: string; count: number }[]): KreislaufState {
  let beutel = state.beutel;
  for (const s of stacks) beutel = viaHud(beutel, { type: 'grant', to: [BEUTEL_ID], stacks: [{ item: s.item, count: s.count }], reason: 'kiste' }) ?? beutel;
  return { ...state, beutel };
}

/** Ein Schlag mit dem Werkzeug: zählt die Abnutzung hoch (nur Anzeige, wirkt sich nicht auf die Kraft aus). */
export function wearToolSwing(state: KreislaufState, tool: WearKey): KreislaufState {
  const abnutzung = wearAfterSwing(state.abnutzung, tool);
  return abnutzung === state.abnutzung ? state : { ...state, abnutzung };
}

/** Pflege an der Werkbank: alle Werkzeuge werden ohne Kosten wieder wie neu; `null`, wenn keine Werkbank da ist oder nichts zu tun ist. */
export function repairTools(state: KreislaufState, stations: readonly string[]): KreislaufState | null {
  if (!stations.includes(STATION_WERKBANK)) return null;
  const worn = Object.entries(state.abnutzung).some(([k, n]) => isWearKey(k) && wearOwned(k, state.beutel) && (n ?? 0) > 0);
  if (!worn) return null;
  return { ...state, abnutzung: {} };
}

/**
 * Eimer benutzt (3.W2): tauscht den leeren gegen den vollen Eimer oder umgekehrt, über den HUD-Kern (`consume` und `grant`,
 * alles oder nichts), und zählt die Abnutzung hoch (nur Anzeige, nie ein Verlust). `null`, wenn der passende Eimer fehlt.
 */
export function swapBucket(state: KreislaufState, to: 'eimer' | 'eimer-wasser'): KreislaufState | null {
  const from: ItemKey = to === 'eimer' ? 'eimer-wasser' : 'eimer';
  if (countOf(state.beutel, from) < 1) return null;
  const taken = viaHud(state.beutel, { type: 'consume', from: [BEUTEL_ID], item: from, count: 1, reason: 'eimer' });
  const given = taken && viaHud(taken, { type: 'grant', to: [BEUTEL_ID], stacks: [{ item: to, count: 1 }], reason: 'eimer' });
  if (!given) return null;
  return wearToolSwing({ ...state, beutel: given }, 'eimer');
}

/** Beim Setzen einen Block aus dem Beutel nehmen (`consume`); `null`, wenn keiner da ist. */
export function placeFromBeutel(state: KreislaufState, item: ItemKey): KreislaufState | null {
  const beutel = viaHud(state.beutel, { type: 'consume', from: [BEUTEL_ID], item, count: 1, reason: 'setzen' });
  if (!beutel) return null;
  return { ...state, beutel, gesetzt: addTo(state.gesetzt, item, 1) };
}

/** Etwas verbrauchen, ohne es zu setzen (#2230: Pfeil, Essen); `null`, wenn keins da ist. */
export function useFromBeutel(state: KreislaufState, item: ItemKey): KreislaufState | null {
  const beutel = viaHud(state.beutel, { type: 'consume', from: [BEUTEL_ID], item, count: 1, reason: 'verbraucht' });
  return beutel ? { ...state, beutel } : null;
}

export interface GoalLine {
  label: string;
  have: number;
  need: number;
}

export interface GoalStatus {
  /** 0..2 = aktueller Schritt, 3 = geschafft. */
  step: 0 | 1 | 2 | 3;
  title: string;
  lines: GoalLine[];
}

const GOAL_COLLECT: readonly [ItemKey, number][] = [
  ['holz', 3],
  ['pflaster', 3],
  ['erde', 2],
  ['zweig', 2],
];

function lines(source: Beutel, wanted: readonly [ItemKey, number][]): GoalLine[] {
  return wanted.map(([k, n]) => ({ label: ITEM_NAMES[k], have: Math.min(n, countOf(source, k)), need: n }));
}

/** Das Ziel in drei Schritten, abgeleitet aus dem Zustand (nichts Eigenes gespeichert). */
export function goalOf(state: KreislaufState): GoalStatus {
  const collect = lines(state.gesammelt, GOAL_COLLECT);
  if (collect.some((l) => l.have < l.need)) {
    return { step: 0, title: '1. Sammle Funde: schürfe Bäume, Steine und Laub', lines: collect };
  }
  const craftLines = lines(state.gebastelt, [
    ['fachwerk', 4],
    ['dachziegel', 2],
  ]);
  if (craftLines.some((l) => l.have < l.need)) {
    return { step: 1, title: '2. Bastle Fachwerk und Dach im Beutel', lines: craftLines };
  }
  const buildLines = lines(state.gesetzt, [
    ['fachwerk', 4],
    ['dachziegel', 2],
  ]);
  if (buildLines.some((l) => l.have < l.need)) {
    return { step: 2, title: '3. Baue dein Häuschen: setze Fachwerk und Dach', lines: buildLines };
  }
  return { step: 3, title: 'Geschafft: dein Häuschen steht! Schürfe weiter oder baue frei.', lines: [] };
}

export const KREISLAUF_STORAGE_KEY = 'brett-und-blatt:kloetzchenland:kreislauf';

function cleanBeutel(raw: unknown): Beutel {
  const out: Beutel = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const k of ITEM_KEYS) {
    const v = (raw as Record<string, unknown>)[k];
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) out[k] = Math.min(9999, Math.trunc(v));
  }
  // Unbekannte Arten aus einem neueren Stand (etwa aus einer Kiste) bleiben liegen, statt beim Laden zu verschwinden.
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!(ITEM_KEYS as readonly string[]).includes(k) && isKisteItem(k) && typeof v === 'number' && Number.isFinite(v) && v > 0) out[k as ItemKey] = Math.min(9999, Math.trunc(v));
  }
  return out;
}

function cleanWear(raw: unknown): WearMap {
  const out: WearMap = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (isWearKey(k) && typeof v === 'number' && Number.isFinite(v) && v > 0) out[k] = Math.min(WEAR_CAP, Math.trunc(v));
  }
  return out;
}

export function serializeKreislauf(state: KreislaufState): string {
  return JSON.stringify({
    v: 1,
    beutel: state.beutel,
    gesammelt: state.gesammelt,
    gebastelt: state.gebastelt,
    gesetzt: state.gesetzt,
    abnutzung: state.abnutzung,
  });
}

export function parseKreislauf(raw: string | null | undefined): KreislaufState {
  const fresh = createKreislaufState();
  if (!raw) return fresh;
  try {
    const o = JSON.parse(raw) as Record<string, unknown>;
    if (!o || o.v !== 1) return fresh;
    return {
      ...fresh,
      beutel: cleanBeutel(o.beutel),
      gesammelt: cleanBeutel(o.gesammelt),
      gebastelt: cleanBeutel(o.gebastelt),
      gesetzt: cleanBeutel(o.gesetzt),
      abnutzung: cleanWear(o.abnutzung),
    };
  } catch {
    return fresh;
  }
}

/** Seit 17.12.2026 standardmäßig an; abschalten mit `?kreislauf=0` oder gespeichert `0` unter `brett-und-blatt:kreislauf`. */
export function kreislaufEnabled(loc: { search: string; hash: string } | undefined, stored?: string | null): boolean {
  const pick = (s: string): string | null => {
    const i = s.indexOf('?');
    if (i < 0) return null;
    return new URLSearchParams(s.slice(i)).get('kreislauf');
  };
  const v = loc ? (pick(loc.search) ?? pick(loc.hash)) : null;
  const val = v ?? stored ?? null;
  if (val === '0' || val === 'aus') return false;
  return true;
}
