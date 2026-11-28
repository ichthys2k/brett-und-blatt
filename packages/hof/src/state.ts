import { PLANTS, isPlantId, plantById, type PlantId } from './plants';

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
}

export interface HofState {
  version: number;
  devices: Record<string, HofLedger>;
  /** Die Beete (Nummer → Beet); gleich auf allen Geräten, die jüngste Änderung gewinnt. */
  plots: Record<string, Plot>;
}

export function createHof(): HofState {
  return { version: STATE_VERSION, devices: {}, plots: {} };
}

const emptyLedger = (): HofLedger => ({ waterEarned: 0, waterUsed: 0, waterDays: {}, harvested: {}, spent: {} });

function withLedger(state: HofState, deviceId: string): { next: HofState; ledger: HofLedger } {
  const old = state.devices[deviceId] ?? emptyLedger();
  const ledger: HofLedger = { ...old, waterDays: { ...old.waterDays }, harvested: { ...old.harvested }, spent: { ...old.spent } };
  return { next: { ...state, devices: { ...state.devices, [deviceId]: ledger }, plots: { ...state.plots } }, ledger };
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
  if (!Number.isInteger(index) || index < 0 || index >= plotCount(state) || !isPlantId(plant)) return state;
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
