import { PLANTS, crossResult, isPlantId, plantById, plantIndex, type Plant, type PlantId } from './plants';

/*
 * Zustand des Hofs (#988): je Gerät ein Kassenbuch mit nur wachsenden Zählern (Wasser, Ernte), dazu die Beete. Ein Beet gilt
 * nach „die jüngste Änderung gewinnt“ (`at`), damit der Abgleich zwischen Geräten (wie bei Brezelbach) reihenfolgeunabhängig
 * bleibt. Reine Logik: Uhr, Speicher und Zufall kommen von außen. Nichts verwelkt, nichts geht verloren.
 */

export const STATE_VERSION = 1;
/** Beete am Anfang (2 × 2); später mehr (Phase H2 ff.). */
export const PLOTS_START = 4;
/** Höchstzahl der Beete (6 × 6). */
export const PLOTS_MAX = 36;
/** So viel Gießwasser verdient ein Pass höchstens am Tag (die Tagesration des Hofs). */
export const WATER_PER_DAY = 12;
/** So viele Wassereinheiten bringt eine gespielte Partie. */
export const WATER_PER_GAME = 2;

/** Ein Beet: leer (`plant` fehlt) oder bepflanzt. `at` ist der Zeitpunkt der letzten Änderung (ms). */
export interface Plot {
  plant?: PlantId;
  sownAt?: number;
  /** Wie oft gegossen. */
  watered?: number;
  at: number;
}

export interface HofLedger {
  /** Verdientes Gießwasser dieses Geräts; wächst nur. */
  waterEarned: number;
  /** Verbrauchtes Gießwasser dieses Geräts; wächst nur. */
  waterUsed: number;
  /** Gießwasser je Tag (`JJJJ-MM-TT`), das dieses Gerät verdient hat; für die Tagesration. */
  waterDays: Record<string, number>;
  /** Geerntet je Pflanze; wächst nur. */
  harvested: Partial<Record<PlantId, number>>;
  /** Verbrauchte Ernte je Pflanze (Phase H4: Zutaten); wächst nur. */
  spent: Partial<Record<PlantId, number>>;
  /** Freigeschaltete Kreuzungen (H3): Bitmaske über `PLANTS`, nur ODER. */
  crossed: number;
  /** Gekochte Rezepte (H4): Kennung → 1, nur wachsend. */
  cooked?: Record<string, 1>;
  /** Von den Stationen gelieferte und beim Kochen verbrauchte Produkte (H5), nur wachsend. */
  produced?: Partial<Record<'mehl' | 'honig' | 'eier', number>>;
  usedProducts?: Partial<Record<'mehl' | 'honig' | 'eier', number>>;
  /** Das Pflanzen-Album (H3): welche Pflanzen je geerntet wurden, Bitmaske über `PLANTS`, nur ODER. */
  album: number;
  /** Im Klostergarten gezogene Pflanzen (#1015): Bitmaske über `PLANTS`, nur ODER; zählt fürs Album, bringt sonst nichts. */
  gardenAlbum?: number;
}

export interface HofState {
  version: number;
  devices: Record<string, HofLedger>;
  /** Die Beete (Nummer → Beet); gleich auf allen Geräten, die jüngste Änderung gewinnt. */
  plots: Record<string, Plot>;
  /** Die Aufträge der Stationen (H5), je Station der jüngste; `startedAt` fehlt, wenn die Station frei ist. */
  stations?: Record<string, { startedAt?: number; at: number }>;
}

export function createHof(): HofState {
  return { version: STATE_VERSION, devices: {}, plots: {} };
}

const emptyLedger = (): HofLedger => ({ waterEarned: 0, waterUsed: 0, waterDays: {}, harvested: {}, spent: {}, crossed: 0, album: 0 });

export function withLedger(state: HofState, deviceId: string): { next: HofState; ledger: HofLedger } {
  const old = state.devices[deviceId] ?? emptyLedger();
  const ledger: HofLedger = { ...old, waterDays: { ...old.waterDays }, harvested: { ...old.harvested }, spent: { ...old.spent }, ...(old.cooked ? { cooked: { ...old.cooked } } : {}), ...(old.produced ? { produced: { ...old.produced } } : {}), ...(old.usedProducts ? { usedProducts: { ...old.usedProducts } } : {}) };
  return { next: { ...state, devices: { ...state.devices, [deviceId]: ledger }, plots: { ...state.plots }, ...(state.stations ? { stations: { ...state.stations } } : {}) }, ledger };
}

export function dayKey(now: number): string {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// ---------------------------------------------------------------- Wasser

/** Gießwasser, das über alle Geräte verdient wurde, minus das verbrauchte. */
export function waterBalance(state: HofState): number {
  let sum = 0;
  for (const l of Object.values(state.devices)) sum += l.waterEarned - l.waterUsed;
  return Math.max(0, sum);
}

/** Wie viel Wasser an diesem Tag über alle Geräte verdient wurde. */
export function waterToday(state: HofState, day: string): number {
  return Object.values(state.devices).reduce((sum, l) => sum + (l.waterDays[day] ?? 0), 0);
}

/**
 * Eine gespielte Partie füllt die Gießkanne (`units`, Standard `WATER_PER_GAME`), höchstens bis zur Tagesration.
 * Gibt den neuen Stand und die tatsächlich gutgeschriebene Menge zurück.
 */
export function earnWater(state: HofState, deviceId: string, now: number, units = WATER_PER_GAME): { state: HofState; gained: number } {
  const day = dayKey(now);
  const wanted = Number.isFinite(units) ? Math.floor(units) : 0;
  const gained = Math.max(0, Math.min(wanted, WATER_PER_DAY - waterToday(state, day)));
  if (gained <= 0) return { state, gained: 0 };
  const { next, ledger } = withLedger(state, deviceId);
  ledger.waterEarned += gained;
  ledger.waterDays[day] = (ledger.waterDays[day] ?? 0) + gained;
  return { state: next, gained };
}

// ---------------------------------------------------------------- Beete

/** Wie viele Beete es gibt (Phase H2 lässt sie wachsen). */
export const plotCount = (_state: HofState): number => PLOTS_START;

export const plotAt = (state: HofState, index: number): Plot | undefined => state.plots[String(index)];

export type PlotStatus = 'empty' | 'growing' | 'thirsty' | 'ready';

/** Zustand eines Beets: leer, wächst (Zeit fehlt), durstig (Wasser fehlt, Zeit reicht) oder reif. */
export function plotStatus(state: HofState, index: number, now: number): PlotStatus {
  const plot = plotAt(state, index);
  const plant = plantById(plot?.plant);
  if (!plot || !plant) return 'empty';
  const timeOk = now - (plot.sownAt ?? now) >= plant.growMs;
  const waterOk = (plot.watered ?? 0) >= plant.water;
  if (timeOk && waterOk) return 'ready';
  if (timeOk) return 'thirsty';
  return 'growing';
}

/** Säen: nur auf ein leeres, vorhandenes Beet. */
export function sow(state: HofState, deviceId: string, index: number, plant: PlantId, now: number): HofState {
  if (!Number.isInteger(index) || index < 0 || index >= plotCount(state) || !isPlantId(plant) || !isUnlocked(state, plant)) return state;
  if (plotStatus(state, index, now) !== 'empty') return state;
  const { next } = withLedger(state, deviceId);
  next.plots[String(index)] = { plant, sownAt: now, watered: 0, at: nextAt(state, now) };
  return next;
}

/** Gießen: eine Wassereinheit auf ein Beet, das noch Wasser braucht. */
export function water(state: HofState, deviceId: string, index: number, now: number): HofState {
  const plot = plotAt(state, index);
  const plant = plantById(plot?.plant);
  if (!plot || !plant || (plot.watered ?? 0) >= plant.water || waterBalance(state) < 1) return state;
  const { next, ledger } = withLedger(state, deviceId);
  ledger.waterUsed += 1;
  next.plots[String(index)] = { ...plot, watered: (plot.watered ?? 0) + 1, at: nextAt(state, now) };
  return next;
}

/** Ernten: nur ein reifes Beet; die Ernte kommt in den Vorrat, das Beet ist wieder leer. */
export function harvest(state: HofState, deviceId: string, index: number, now: number): HofState {
  if (plotStatus(state, index, now) !== 'ready') return state;
  const plot = plotAt(state, index)!;
  const plant = plantById(plot.plant)!;
  const { next, ledger } = withLedger(state, deviceId);
  ledger.harvested[plant.id] = (ledger.harvested[plant.id] ?? 0) + plant.yield;
  ledger.album |= 1 << plantIndex(plant.id);
  next.plots[String(index)] = { at: nextAt(state, now) };
  return next;
}

/** Zeitstempel einer Änderung: nie kleiner als die jüngste bisherige, damit „die jüngste gewinnt“ auch bei gleicher Uhr stimmt. */
function nextAt(state: HofState, now: number): number {
  return Math.max(now, ...Object.values(state.plots).map((p) => p.at + 1));
}

// ---------------------------------------------------------------- Vorrat

/** Vorrat an Ernte je Pflanze (geerntet minus verbraucht, über alle Geräte). */
export function stock(state: HofState): Record<PlantId, number> {
  const out = Object.fromEntries(PLANTS.map((p) => [p.id, 0])) as Record<PlantId, number>;
  for (const l of Object.values(state.devices)) {
    for (const p of PLANTS) out[p.id] += (l.harvested[p.id] ?? 0) - (l.spent[p.id] ?? 0);
  }
  for (const p of PLANTS) out[p.id] = Math.max(0, out[p.id]);
  return out;
}

/** Verbraucht Ernte (Zutaten, Phase H4); nur, wenn genug da ist. */
export function spendStock(state: HofState, deviceId: string, plant: PlantId, amount: number): HofState {
  const n = Math.floor(amount);
  if (!isPlantId(plant) || n < 1 || stock(state)[plant] < n) return state;
  const { next, ledger } = withLedger(state, deviceId);
  ledger.spent[plant] = (ledger.spent[plant] ?? 0) + n;
  return next;
}

// ---------------------------------------------------------------- Kreuzen und Album (Phase H3)

/** Beete je Reihe (die Beete liegen von links nach rechts, Reihe für Reihe). */
export const PLOT_COLS = 2;

/** Liegen zwei Beete nebeneinander (waagerecht oder senkrecht, nicht schräg)? */
export function plotsAdjacent(a: number, b: number): boolean {
  if (!Number.isInteger(a) || !Number.isInteger(b) || a === b || a < 0 || b < 0) return false;
  const [ra, ca] = [Math.floor(a / PLOT_COLS), a % PLOT_COLS];
  const [rb, cb] = [Math.floor(b / PLOT_COLS), b % PLOT_COLS];
  return Math.abs(ra - rb) + Math.abs(ca - cb) === 1;
}

const anyLedger = (state: HofState, test: (l: HofLedger) => boolean): boolean => Object.values(state.devices).some(test);

/** Darf diese Pflanze gesät werden? Grundpflanzen immer, Kreuzungen erst, wenn sie gekreuzt wurden. */
export function isUnlocked(state: HofState, id: PlantId): boolean {
  const plant = plantById(id);
  if (!plant) return false;
  if (!plant.parents) return true;
  const bit = 1 << plantIndex(id);
  return anyLedger(state, (l) => (l.crossed & bit) !== 0);
}

/** Die Pflanzen, die jetzt gesät werden dürfen. */
export const unlockedPlants = (state: HofState): Plant[] => PLANTS.filter((p) => isUnlocked(state, p.id));

/** Was beim Kreuzen der beiden Beete entstünde (reif, nebeneinander, zwei verschiedene Grundpflanzen); sonst `undefined`. Zum Vorher-Anzeigen. */
export function crossPreview(state: HofState, a: number, b: number, now: number): Plant | undefined {
  if (!plotsAdjacent(a, b) || plotStatus(state, a, now) !== 'ready' || plotStatus(state, b, now) !== 'ready') return undefined;
  return crossResult(plotAt(state, a)?.plant, plotAt(state, b)?.plant);
}

/**
 * Kreuzen: zwei reife Beete nebeneinander mit verschiedenen Grundpflanzen. Die Kreuzung gelingt immer und schaltet die neue Sorte
 * dauerhaft frei; beide Beete sind danach leer (die Ernte wird dabei nicht gutgeschrieben).
 */
export function cross(state: HofState, deviceId: string, a: number, b: number, now: number): HofState {
  const result = crossPreview(state, a, b, now);
  if (!result) return state;
  const { next, ledger } = withLedger(state, deviceId);
  ledger.crossed |= 1 << plantIndex(result.id);
  const at = nextAt(state, now);
  next.plots[String(a)] = { at };
  next.plots[String(b)] = { at: at + 1 };
  return next;
}

/** Hat das Album diese Pflanze (je geerntet oder im Klostergarten gezogen)? */
export function albumHas(state: HofState, id: PlantId): boolean {
  const bit = 1 << plantIndex(id);
  return anyLedger(state, (l) => ((l.album | (l.gardenAlbum ?? 0)) & bit) !== 0);
}

/** Wurde die Pflanze im Klostergarten gezogen (#1015)? Für das Kloster-Siegel im Album. */
export function gardenAlbumHas(state: HofState, id: PlantId): boolean {
  const bit = 1 << plantIndex(id);
  return anyLedger(state, (l) => ((l.gardenAlbum ?? 0) & bit) !== 0);
}

/**
 * Pflanzen aus einer Partie Klostergarten (#1015) ins Album eintragen. Sonst ändert sich nichts: kein Wasser, keine Ernte,
 * keine freigeschalteten Kreuzungen – die Obergrenze des Hofs bleibt unberührt. Gibt den Stand unverändert zurück, wenn nichts neu ist.
 */
export function noteGardenAlbum(state: HofState, deviceId: string, plants: readonly unknown[]): HofState {
  let bits = 0;
  for (const id of plants) if (isPlantId(id)) bits |= 1 << plantIndex(id);
  if (bits === 0) return state;
  const old = state.devices[deviceId];
  if (old && ((old.gardenAlbum ?? 0) | bits) === (old.gardenAlbum ?? 0)) return state;
  const { next, ledger } = withLedger(state, deviceId);
  ledger.gardenAlbum = (ledger.gardenAlbum ?? 0) | bits;
  return next;
}

/** Wie viele Pflanzen das Album hat. */
export const albumCount = (state: HofState): number => PLANTS.filter((p) => albumHas(state, p.id)).length;

/**
 * Kocht ein Rezept: verbraucht die Ernte und merkt es dauerhaft. Nur, wenn es noch nicht gekocht ist und die Ernte reicht.
 * (Die Rezepte stehen in `recipes.ts`; sie sind hier eingebunden, damit der Vorrat nur an einer Stelle gebucht wird.)
 */
export function cook(state: HofState, deviceId: string, recipeId: string, recipe: { plant: PlantId; amount: number }): HofState {
  if (state.devices && Object.values(state.devices).some((l) => (l.cooked?.[recipeId] ?? 0) > 0)) return state;
  if (stock(state)[recipe.plant] < recipe.amount) return state;
  const spent = spendStock(state, deviceId, recipe.plant, recipe.amount);
  if (spent === state) return state;
  const { next, ledger } = withLedger(spent, deviceId);
  ledger.cooked = { ...(ledger.cooked ?? {}), [recipeId]: 1 };
  return next;
}

/**
 * Marken für Stempel in Brezelbach (Bitmaske, Reihenfolge `HOF_MARKS`): erste Ernte, alle fünf Grundpflanzen im Album,
 * alle zehn Kreuzungen freigeschaltet, ganzes Album, erstes Rezept, alle Rezepte. Die Seite trägt sie ein; sie wachsen nur.
 */
export function hofMarks(state: HofState, recipeCount: number): number {
  const base = PLANTS.filter((p) => !p.parents);
  const hybrids = PLANTS.filter((p) => p.parents);
  const cookedAll = new Set(Object.values(state.devices).flatMap((l) => Object.keys(l.cooked ?? {})));
  const marks = [
    Object.values(state.devices).some((l) => Object.values(l.harvested).some((n) => (n ?? 0) > 0)),
    base.every((p) => albumHas(state, p.id)),
    hybrids.every((p) => isUnlocked(state, p.id)),
    PLANTS.every((p) => albumHas(state, p.id)),
    cookedAll.size >= 1,
    recipeCount > 0 && cookedAll.size >= recipeCount,
  ];
  return marks.reduce((mask, on, i) => (on ? mask | (1 << i) : mask), 0);
}
