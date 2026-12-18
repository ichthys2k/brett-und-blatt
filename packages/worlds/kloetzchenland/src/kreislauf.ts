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
  BLOCK_WOOD,
} from '@brett-und-blatt/welt3d/light';
import {
  applyIntent,
  beutelToContainer,
  canCraft as hudCanCraft,
  containerToBeutel,
  type HudIntent,
  type RecipeDef,
} from '@brett-und-blatt/hud/light';
import { BEUTEL_ID, KLOETZCHEN_HUD, KLOETZCHEN_ITEMS, KLOETZCHEN_RECIPES, type ItemKey } from './hud';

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

/** Zeit zwischen zwei Schlägen bei gehaltener Taste (Sekunden). */
export const SWING_INTERVAL = 0.32;
/** Kraft eines Schlags; ein Block braucht `hardness / SWING_INTERVAL` Schläge. */
export const SWING_POWER = SWING_INTERVAL;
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
  [BLOCK_WATER]: Number.POSITIVE_INFINITY,
  [BLOCK_AIR]: Number.POSITIVE_INFINITY,
};

export function hardnessOf(blockId: number): number {
  return HARDNESS[blockId] ?? Number.POSITIVE_INFINITY;
}

export function isMineable(blockId: number): boolean {
  return Number.isFinite(hardnessOf(blockId));
}

/** Wie viele Schläge ein Block braucht. */
export function swingsNeeded(blockId: number): number {
  const h = hardnessOf(blockId);
  return Number.isFinite(h) ? Math.max(1, Math.ceil(h / SWING_POWER - 1e-9)) : Number.POSITIVE_INFINITY;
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

/** Funde beim Abbauen: Hauptfund plus Zweig aus dem Laub (jedes zweite Mal, per Positionshash). */
export function dropsOf(blockId: number, pos: readonly [number, number, number]): Drop[] {
  const main = itemOfBlock(blockId);
  if (!main) return [];
  const drops: Drop[] = [{ item: main, count: 1 }];
  if (blockId === BLOCK_LEAF && posHash(pos[0], pos[1], pos[2]) < 0.5) {
    drops.push({ item: 'zweig', count: 1 });
  }
  return drops;
}

export type Beutel = Partial<Record<ItemKey, number>>;

export interface Recipe {
  id: string;
  name: string;
  needs: Beutel;
  makes: { item: ItemKey; count: number };
}

export const RECIPES: readonly Recipe[] = KLOETZCHEN_RECIPES.map((r) => ({
  id: r.id,
  name: r.name,
  needs: Object.fromEntries(r.needs.map((n) => [n.item, n.count])) as Beutel,
  makes: { item: r.makes[0]!.item as ItemKey, count: r.makes[0]!.count },
}));

function recipeDef(recipe: Recipe): RecipeDef {
  return {
    id: recipe.id,
    name: recipe.name,
    needs: (Object.entries(recipe.needs) as [ItemKey, number][]).filter(([, n]) => n > 0).map(([item, count]) => ({ item, count })),
    makes: [recipe.makes],
  };
}

/** Wendet einen Zugvorschlag auf den Beutel an (über den HUD-Kern); `null`, wenn er abgelehnt wird. Arten mit 0 bleiben stehen. */
function viaHud(beutel: Beutel, intent: HudIntent): Beutel | null {
  const spec = KLOETZCHEN_HUD;
  const result = applyIntent({ [BEUTEL_ID]: beutelToContainer(beutel, spec.items) }, spec.items, spec, { seq: 0, by: 'ich', base: {}, intent });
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
}

export function createKreislaufState(): KreislaufState {
  return { mining: idleMining(), beutel: {}, gesammelt: {}, gebastelt: {}, gesetzt: {} };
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
  const progress = Math.min(1, m.progress + SWING_POWER / hardness);
  if (progress >= 1 - 1e-9) {
    return { mining: idleMining(), swung: true, broken: true, crackStage: 0 };
  }
  m = { ...m, progress, cooldown: SWING_INTERVAL };
  return { mining: m, swung: true, broken: false, crackStage: crackStageOf(progress) };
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

export function canCraft(state: KreislaufState, recipe: Recipe): boolean {
  return hudCanCraft({ [BEUTEL_ID]: beutelToContainer(state.beutel, KLOETZCHEN_ITEMS) }, [BEUTEL_ID], recipeDef(recipe));
}

/** Basteln im Beutel (`craft`, alles oder nichts); `times` mehrmals auf einmal (Rezeptbuch, H4). */
export function craft(state: KreislaufState, recipeId: string, times = 1): KreislaufState | null {
  const recipe = RECIPES.find((r) => r.id === recipeId);
  if (!recipe) return null;
  const beutel = viaHud(state.beutel, { type: 'craft', recipe: recipe.id, times, from: [BEUTEL_ID], to: BEUTEL_ID });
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

/** Beim Setzen einen Block aus dem Beutel nehmen (`consume`); `null`, wenn keiner da ist. */
export function placeFromBeutel(state: KreislaufState, item: ItemKey): KreislaufState | null {
  const beutel = viaHud(state.beutel, { type: 'consume', from: [BEUTEL_ID], item, count: 1, reason: 'setzen' });
  if (!beutel) return null;
  return { ...state, beutel, gesetzt: addTo(state.gesetzt, item, 1) };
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
  return out;
}

export function serializeKreislauf(state: KreislaufState): string {
  return JSON.stringify({
    v: 1,
    beutel: state.beutel,
    gesammelt: state.gesammelt,
    gebastelt: state.gebastelt,
    gesetzt: state.gesetzt,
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
