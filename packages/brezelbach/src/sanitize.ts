import { isBuildingId, type BuildingId } from './buildings';
import { CREDITED_LIMIT, DEVICES_LIMIT, STATE_VERSION, createBrezelbach, pruneDays, type BrezelbachState, type DayLog, type DeviceLedger } from './state';

/*
 * Macht aus fremden Daten (Speicher, Abgleich, Hand eines Neugierigen) einen gültigen Stand. Unbekanntes fällt weg,
 * kaputte Zahlen werden zu 0. Nie wirft die Funktion.
 */

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const ID_MAX = 100;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Endliche Zahl ≥ 0, sonst 0. */
function amount(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;
}

/** Ganze Zahl ≥ 0, sonst 0. */
function count(value: unknown): number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : 0;
}

const validId = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= ID_MAX;

function sanitizeDay(raw: unknown): DayLog {
  const log: DayLog = { seconds: 0, games: {} };
  if (!isRecord(raw)) return log;
  log.seconds = amount(raw.seconds);
  if (isRecord(raw.games)) {
    for (const [gameId, n] of Object.entries(raw.games)) if (validId(gameId) && count(n) > 0) log.games[gameId] = count(n);
  }
  return log;
}

function sanitizeLedger(raw: unknown): DeviceLedger {
  const ledger: DeviceLedger = { earned: 0, spent: 0, clicks: 0, bought: {}, lastTick: 0, days: {} };
  if (!isRecord(raw)) return ledger;
  ledger.earned = amount(raw.earned);
  ledger.spent = amount(raw.spent);
  ledger.clicks = count(raw.clicks);
  ledger.lastTick = amount(raw.lastTick);
  if (isRecord(raw.bought)) {
    for (const [id, n] of Object.entries(raw.bought)) if (isBuildingId(id) && count(n) > 0) ledger.bought[id as BuildingId] = count(n);
  }
  if (isRecord(raw.days)) {
    for (const [day, log] of Object.entries(raw.days)) if (DAY.test(day)) ledger.days[day] = sanitizeDay(log);
    ledger.days = pruneDays(ledger.days);
  }
  return ledger;
}

export function sanitizeBrezelbach(raw: unknown): BrezelbachState {
  const state = createBrezelbach();
  if (!isRecord(raw) || raw.version !== STATE_VERSION) return state;
  if (isRecord(raw.devices)) {
    for (const [deviceId, ledger] of Object.entries(raw.devices).slice(0, DEVICES_LIMIT)) {
      if (validId(deviceId)) state.devices[deviceId] = sanitizeLedger(ledger);
    }
  }
  if (Array.isArray(raw.credited)) state.credited = [...new Set(raw.credited.filter(validId))].slice(-CREDITED_LIMIT);
  return state;
}
