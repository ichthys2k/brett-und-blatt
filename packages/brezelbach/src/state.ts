import { BUILDINGS, PRICE_GROWTH, buildingById, type BuildingId } from './buildings';

/*
 * Stand von Brezelbach als reines JSON und reine Funktionen (#822). Kein Bildschirm, keine Uhr, kein Speicher:
 * Zeitpunkte kommen immer als `now` (Millisekunden) herein.
 *
 * Abgleich (Plan, Abschnitt 8): Jedes Gerät führt ein eigenes Kassenbuch mit nur wachsenden Zählern. Der Stand ist die
 * Summe über alle Geräte; beim Zusammenführen (#824) gilt je Gerät und Zähler der größere Wert. So geht nie eine
 * Brezel verloren, auch wenn auf zwei Geräten gleichzeitig gebacken wird.
 */

export const STATE_VERSION = 1;

/** Ein Klick (eine geschlungene Brezel) bringt so viele Brezeln. */
export const CLICK_VALUE = 1;

/** Ertrag in Abwesenheit höchstens so lange (Kinderregel: kein Druck, ständig nachzusehen). */
export const OFFLINE_CAP_SECONDS = 8 * 3600;

/** So viele Tage hebt ein Kassenbuch für Tagesration und Abwechslung auf. */
export const DAYS_KEPT = 7;

/** So viele gutgeschriebene Partien merkt sich der Stand (gegen doppelte Gutschrift). */
export const CREDITED_LIMIT = 200;

/** Höchstens so viele Geräte je Stand (ältere fallen beim Bereinigen nicht weg, aber mehr werden nicht angenommen). */
export const DEVICES_LIMIT = 32;

export interface DayLog {
  /** Gutgeschriebene Backzeit an diesem Tag (Sekunden). */
  seconds: number;
  /** Gespielte Partien je Spiel-id an diesem Tag (für die Abwechslung). */
  games: Record<string, number>;
}

export interface DeviceLedger {
  /** Je verdient: Klicks, Produktion, Backzeit. */
  earned: number;
  /** Je für Gebäude ausgegeben. */
  spent: number;
  /** Geschlungene Brezeln (Klicks). */
  clicks: number;
  /** Gekaufte Gebäude je Art. */
  bought: Partial<Record<BuildingId, number>>;
  /** Letzter Zeitpunkt, bis zu dem dieses Gerät die Produktion gutgeschrieben hat (ms). */
  lastTick: number;
  /** Tagesbuch für Tagesration und Abwechslung, Schlüssel `JJJJ-MM-TT`. */
  days: Record<string, DayLog>;
}

export interface BrezelbachState {
  version: typeof STATE_VERSION;
  devices: Record<string, DeviceLedger>;
  /** Kennungen gutgeschriebener Partien, älteste zuerst. */
  credited: string[];
}

export function createBrezelbach(): BrezelbachState {
  return { version: STATE_VERSION, devices: {}, credited: [] };
}

function emptyLedger(): DeviceLedger {
  return { earned: 0, spent: 0, clicks: 0, bought: {}, lastTick: 0, days: {} };
}

/** Kopie des Stands mit (neu angelegtem) Kassenbuch des Geräts, das sich gefahrlos ändern lässt. */
function withLedger(state: BrezelbachState, deviceId: string): { next: BrezelbachState; ledger: DeviceLedger } {
  const old = state.devices[deviceId] ?? emptyLedger();
  const ledger: DeviceLedger = {
    ...old,
    bought: { ...old.bought },
    days: Object.fromEntries(Object.entries(old.days).map(([day, log]) => [day, { seconds: log.seconds, games: { ...log.games } }])),
  };
  return { next: { ...state, devices: { ...state.devices, [deviceId]: ledger }, credited: [...state.credited] }, ledger };
}

const ledgers = (state: BrezelbachState): DeviceLedger[] => Object.values(state.devices);

/** Je verdiente Brezeln über alle Geräte. */
export function totalEarned(state: BrezelbachState): number {
  return ledgers(state).reduce((sum, l) => sum + l.earned, 0);
}

/** Vorrat in der Backstube. Kann nach einem Abgleich kurz negativ sein, dann ist Kaufen gesperrt. */
export function balance(state: BrezelbachState): number {
  return ledgers(state).reduce((sum, l) => sum + l.earned - l.spent, 0);
}

/** Geschlungene Brezeln über alle Geräte. */
export function totalClicks(state: BrezelbachState): number {
  return ledgers(state).reduce((sum, l) => sum + l.clicks, 0);
}

/** Anzahl einer Gebäudeart über alle Geräte. */
export function owned(state: BrezelbachState, id: BuildingId): number {
  return ledgers(state).reduce((sum, l) => sum + (l.bought[id] ?? 0), 0);
}

/** Brezeln je Sekunde aus allen Gebäuden. */
export function production(state: BrezelbachState): number {
  return BUILDINGS.reduce((sum, b) => sum + owned(state, b.id) * b.rate, 0);
}

/** Preis für die nächsten `amount` Stück einer Art (geometrische Reihe mit `PRICE_GROWTH`). */
export function priceOf(state: BrezelbachState, id: BuildingId, amount = 1): number {
  const building = buildingById(id);
  if (!building || amount < 1) return 0;
  const start = building.baseCost * PRICE_GROWTH ** owned(state, id);
  return (start * (PRICE_GROWTH ** amount - 1)) / (PRICE_GROWTH - 1);
}

export function canBuy(state: BrezelbachState, id: BuildingId, amount = 1): boolean {
  return Number.isInteger(amount) && amount >= 1 && buildingById(id) !== undefined && balance(state) >= priceOf(state, id, amount);
}

/** Kauft `amount` Stück auf diesem Gerät. Reicht der Vorrat nicht, bleibt der Stand unverändert. */
export function buy(state: BrezelbachState, deviceId: string, id: BuildingId, amount = 1): BrezelbachState {
  if (!canBuy(state, id, amount)) return state;
  const price = priceOf(state, id, amount);
  const { next, ledger } = withLedger(state, deviceId);
  ledger.spent += price;
  ledger.bought[id] = (ledger.bought[id] ?? 0) + amount;
  return next;
}

/** Eine Brezel schlingen. */
export function click(state: BrezelbachState, deviceId: string): BrezelbachState {
  const { next, ledger } = withLedger(state, deviceId);
  ledger.earned += CLICK_VALUE;
  ledger.clicks += 1;
  return next;
}

export interface TickResult {
  state: BrezelbachState;
  /** Gutgeschriebene Brezeln. */
  gained: number;
  /** Gutgeschriebene Sekunden (nach Obergrenze). */
  seconds: number;
  /** War die Pause länger als `OFFLINE_CAP_SECONDS`? */
  capped: boolean;
}

/**
 * Schreibt die Produktion seit dem letzten Zeitpunkt gut – im laufenden Betrieb (jede Sekunde) wie nach einer Pause.
 * Gerechnet wird ab dem jüngsten `lastTick` **aller** Geräte, damit dieselbe Zeit nicht auf zwei Geräten zählt.
 * Beim allerersten Aufruf wird nur die Uhr gestellt.
 */
export function tick(state: BrezelbachState, deviceId: string, now: number): TickResult {
  const last = ledgers(state).reduce((max, l) => Math.max(max, l.lastTick), 0);
  const { next, ledger } = withLedger(state, deviceId);
  ledger.lastTick = Math.max(ledger.lastTick, now);
  if (last <= 0 || now <= last) return { state: next, gained: 0, seconds: 0, capped: false };
  const elapsed = (now - last) / 1000;
  const seconds = Math.min(elapsed, OFFLINE_CAP_SECONDS);
  const gained = production(state) * seconds;
  ledger.earned += gained;
  return { state: next, gained, seconds, capped: elapsed > OFFLINE_CAP_SECONDS };
}

/** Tagesschlüssel `JJJJ-MM-TT` in der Ortszeit des Geräts. */
export function dayKey(now: number): string {
  const d = new Date(now);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Gutgeschriebene Backzeit an einem Tag über alle Geräte (Sekunden). */
export function secondsOn(state: BrezelbachState, day: string): number {
  return ledgers(state).reduce((sum, l) => sum + (l.days[day]?.seconds ?? 0), 0);
}

/** Partien eines Spiels an einem Tag über alle Geräte. */
export function gamesOn(state: BrezelbachState, day: string, gameId: string): number {
  return ledgers(state).reduce((sum, l) => sum + (l.days[day]?.games[gameId] ?? 0), 0);
}

/** Bucht eine Gutschrift aus Backzeit ins Kassenbuch des Geräts (für `applyReward`). */
export function bookReward(
  state: BrezelbachState,
  deviceId: string,
  entry: { sessionId: string; gameId: string; seconds: number; pretzels: number; now: number },
): BrezelbachState {
  const { next, ledger } = withLedger(state, deviceId);
  const day = dayKey(entry.now);
  const log = ledger.days[day] ?? { seconds: 0, games: {} };
  log.seconds += entry.seconds;
  log.games[entry.gameId] = (log.games[entry.gameId] ?? 0) + 1;
  ledger.days[day] = log;
  ledger.earned += entry.pretzels;
  ledger.days = pruneDays(ledger.days);
  next.credited = [...next.credited.filter((id) => id !== entry.sessionId), entry.sessionId].slice(-CREDITED_LIMIT);
  return next;
}

/** Behält nur die jüngsten `DAYS_KEPT` Tage. */
export function pruneDays(days: Record<string, DayLog>): Record<string, DayLog> {
  const keep = Object.keys(days).sort().slice(-DAYS_KEPT);
  return Object.fromEntries(keep.map((day) => [day, days[day]!]));
}
