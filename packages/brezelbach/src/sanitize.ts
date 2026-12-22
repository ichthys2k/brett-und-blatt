import { GUILDS, isBuildingId, type BuildingId, type GuildId } from './buildings';
import { GUILD_DAY_MAX_AHEAD_MS } from './guildDays';
import { isUpgradeId } from './upgrades';
import { MAX_ERA } from './rights';
import { TREAT_BITS } from './treats';
import { SANTA_MAX } from './santa';
import { CRIB_BITS } from './crib';
import { GOLDEN_BOOSTS, type GoldenBoost } from './boosts';
import { FED_DAYS_KEPT, LEVEL_MAX } from './sourdough';
import { clampStaff } from './away';
import { cleanBakeryName } from './bakery';
import { isPastryId } from './pastry';
import { FEST_IDS, type FestId } from './calendar';
import { FESTIVALS } from './festivals';
import { REPEAT_MAX, discoveryById, isDiscoveryId } from './tree';
import { BAKES_KEPT, FEST_COUNTS_KEPT, FEST_YEARS_KEPT, CREDITED_LIMIT, DEVICES_LIMIT, GAMES_EVER_LIMIT, IMPORTS_KEPT, SHOP_OWNED_LIMIT, STATE_VERSION, createBrezelbach, pruneDays, pruneHerald, pruneXmas, type Bake, type BrezelbachState, type DayLog, type DeviceLedger, type Kept } from './state';

/*
 * Macht aus fremden Daten (Speicher, Abgleich, Hand eines Neugierigen) einen gültigen Stand. Unbekanntes fällt weg,
 * kaputte Zahlen werden zu 0. Nie wirft die Funktion.
 */

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const ID_MAX = 100;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Obergrenzen (PKG-12): weit über allem, was man spielend erreicht, aber so klein, dass nichts zu Infinity/NaN überläuft. */
const AMOUNT_MAX = 1e30;
const COUNT_MAX = 1e12;
/** Stück je Gebäude: Der Preis wächst mit 1,12^n und liefe darüber (n ≈ 6000) in Infinity. */
const BOUGHT_MAX = 5_000;

/** Endliche Zahl ≥ 0 (höchstens `AMOUNT_MAX`), sonst 0. */
function amount(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.min(value, AMOUNT_MAX) : 0;
}

/** Ganze Zahl ≥ 0 (höchstens `COUNT_MAX`), sonst 0. */
function count(value: unknown): number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 ? Math.min(value, COUNT_MAX) : 0;
}

const validId = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= ID_MAX;

function sanitizeDay(raw: unknown): DayLog {
  const log: DayLog = { seconds: 0, games: {} };
  if (!isRecord(raw)) return log;
  log.seconds = amount(raw.seconds);
  if (isRecord(raw.games)) {
    for (const [gameId, n] of Object.entries(raw.games)) if (validId(gameId) && count(n) > 0) log.games[gameId] = count(n);
  }
  if (count(raw.golden) > 0) log.golden = count(raw.golden);
  if (count(raw.stars) > 0) log.stars = count(raw.stars);
  return log;
}

function sanitizeLedger(raw: unknown): DeviceLedger {
  const ledger: DeviceLedger = { earned: 0, spent: 0, clicks: 0, bought: {}, lastTick: 0, days: {} };
  if (!isRecord(raw)) return ledger;
  ledger.earned = amount(raw.earned);
  ledger.spent = amount(raw.spent);
  ledger.clicks = count(raw.clicks);
  ledger.lastTick = amount(raw.lastTick);
  if (amount(raw.dup) > 0) ledger.dup = amount(raw.dup);
  if (Array.isArray(raw.bakes)) {
    const bakes: Bake[] = [];
    for (const b of raw.bakes) if (Array.isArray(b) && amount(b[1]) > amount(b[0]) && amount(b[2]) > 0) bakes.push([amount(b[0]), amount(b[1]), amount(b[2])]);
    if (bakes.length > 0) ledger.bakes = bakes.slice(-BAKES_KEPT);
  }
  if (isRecord(raw.bought)) {
    for (const [id, n] of Object.entries(raw.bought)) if (isBuildingId(id) && count(n) > 0) ledger.bought[id as BuildingId] = Math.min(BOUGHT_MAX, count(n));
  }
  if (isRecord(raw.days)) {
    for (const [day, log] of Object.entries(raw.days)) if (DAY.test(day)) ledger.days[day] = sanitizeDay(log);
    ledger.days = pruneDays(ledger.days);
  }
  if (isRecord(raw.guildUntil)) {
    const until: Partial<Record<GuildId, number>> = {};
    // Ein Zunfttag reicht nie weiter als 4 Std. in die Zukunft (Obergrenze plus Privileg); alles Spätere stammt von einer falschen Geräteuhr.
    const latest = Date.now() + GUILD_DAY_MAX_AHEAD_MS + 2 * 3600_000;
    for (const g of GUILDS) if (amount(raw.guildUntil[g.id]) > 0) until[g.id] = Math.min(amount(raw.guildUntil[g.id]), latest);
    if (Object.keys(until).length > 0) ledger.guildUntil = until;
  }
  if (isRecord(raw.sourdough)) {
    const d = raw.sourdough;
    const fed = Array.isArray(d.fed) ? [...new Set(d.fed.filter((day): day is string => typeof day === 'string' && DAY.test(day)))].sort().slice(-FED_DAYS_KEPT) : [];
    const dough = { started: amount(d.started), fedMs: amount(d.fedMs), lostMs: amount(d.lostMs), harvested: count(d.harvested), spent: count(d.spent), ...(fed.length > 0 ? { fed } : {}) };
    if (dough.started > 0 || dough.harvested > 0 || dough.spent > 0 || dough.fedMs > 0) ledger.sourdough = dough;
  }
  if (isRecord(raw.bakery) && typeof raw.bakery.name === 'string' && amount(raw.bakery.at) > 0) {
    const name = cleanBakeryName(raw.bakery.name);
    if (name !== null) ledger.bakery = { name, at: amount(raw.bakery.at) };
  }
  if (isRecord(raw.pastry) && isPastryId(raw.pastry.id) && amount(raw.pastry.at) > 0) ledger.pastry = { id: raw.pastry.id, at: amount(raw.pastry.at) };
  if (count(raw.bookStamps) > 0) ledger.bookStamps = Math.min(100_000, count(raw.bookStamps));
  if (isRecord(raw.festYears)) {
    const years: Record<string, number> = {};
    for (const [y, n] of Object.entries(raw.festYears)) if (/^\d{4}$/.test(y) && count(n) > 0 && Object.keys(years).length < FEST_YEARS_KEPT) years[y] = count(n) & ((1 << FEST_IDS.length) - 1);
    if (Object.keys(years).length > 0) ledger.festYears = years;
  }
  if (isRecord(raw.queue) && Array.isArray(raw.queue.ids) && amount(raw.queue.at) > 0) {
    const ids = [...new Set(raw.queue.ids.filter((id): id is string => typeof id === 'string' && isDiscoveryId(id)))].slice(0, 8);
    ledger.queue = { ids, at: amount(raw.queue.at) };
  }
  if (isRecord(raw.slots) && Array.isArray(raw.slots.ids) && amount(raw.slots.at) > 0) {
    const ids = [...new Set(raw.slots.ids.filter((id): id is string => typeof id === 'string' && isUpgradeId(id)))].slice(0, 3);
    ledger.slots = { ids, at: amount(raw.slots.at) };
  }
  if (isRecord(raw.hofBoost)) {
    const boost: Partial<Record<BuildingId, number>> = {};
    for (const [id, value] of Object.entries(raw.hofBoost)) {
      if (isBuildingId(id) && amount(value) > 0) boost[id] = Math.min(20, Math.floor(amount(value)));
    }
    if (Object.keys(boost).length > 0) ledger.hofBoost = boost;
  }
  if (amount(raw.hofMarks) > 0 && (Math.floor(amount(raw.hofMarks)) & 0b111111) > 0) ledger.hofMarks = Math.floor(amount(raw.hofMarks)) & 0b111111;
  if (amount(raw.born) > 0) ledger.born = amount(raw.born);
  if (isRecord(raw.fest)) {
    const fest: Partial<Record<FestId, number>> = {};
    for (const id of FEST_IDS) {
      const bits = count(raw.fest[id]) & ((1 << FESTIVALS[id].items.length) - 1);
      if (bits > 0) fest[id] = bits;
    }
    if (Object.keys(fest).length > 0) ledger.fest = fest;
  }
  if (isRecord(raw.festCounts)) {
    const counts: Record<string, number> = {};
    for (const [key, n] of Object.entries(raw.festCounts)) if (/^[a-z]+:\d{4}:[a-z0-9-]+$/.test(key) && count(n) > 0 && Object.keys(counts).length < FEST_COUNTS_KEPT) counts[key] = Math.min(10_000, count(n));
    if (Object.keys(counts).length > 0) ledger.festCounts = counts;
  }
  if (amount(raw.knowledge) > 0) ledger.knowledge = amount(raw.knowledge);
  if (amount(raw.playSec) > 0) ledger.playSec = amount(raw.playSec);
  if (amount(raw.shopMin) > 0) ledger.shopMin = amount(raw.shopMin);
  if (isRecord(raw.discoveryLevels)) {
    const levels: Record<string, number> = {};
    for (const [id, n] of Object.entries(raw.discoveryLevels)) if (discoveryById(id)?.repeatable && count(n) > 0) levels[id] = Math.min(REPEAT_MAX, count(n));
    if (Object.keys(levels).length > 0) ledger.discoveryLevels = levels;
  }
  if (raw.namedEver === true) ledger.namedEver = true;
  if (count(raw.staff) > 0) ledger.staff = clampStaff(count(raw.staff));
  if (isRecord(raw.levels)) {
    const levels: Partial<Record<BuildingId, number>> = {};
    for (const [id, n] of Object.entries(raw.levels)) if (isBuildingId(id) && count(n) > 0) levels[id as BuildingId] = Math.min(LEVEL_MAX, count(n));
    if (Object.keys(levels).length > 0) ledger.levels = levels;
  }
  if (isRecord(raw.goldenUntil)) {
    const until: Partial<Record<GoldenBoost, number>> = {};
    for (const kind of GOLDEN_BOOSTS) if (amount(raw.goldenUntil[kind]) > 0) until[kind] = amount(raw.goldenUntil[kind]);
    if (Object.keys(until).length > 0) ledger.goldenUntil = until;
  }
  if (isRecord(raw.upgrades)) {
    const ups: Record<string, number> = {};
    for (const [id, n] of Object.entries(raw.upgrades)) if (isUpgradeId(id) && count(n) > 0) ups[id] = 1;
    if (Object.keys(ups).length > 0) ledger.upgrades = ups;
  }
  if (Array.isArray(raw.imports)) {
    const ids = [...new Set(raw.imports.filter((id): id is string => typeof id === 'string' && /^ec:\d{1,16}$/.test(id)))].slice(-IMPORTS_KEPT);
    if (ids.length > 0) ledger.imports = ids;
  }
  if (Array.isArray(raw.herald)) {
    const days = pruneHerald(raw.herald.filter((d): d is string => typeof d === 'string' && DAY.test(d)));
    if (days.length > 0) ledger.herald = days;
  }
  if (isRecord(raw.privileges)) {
    const privileges: Record<string, 1> = {};
    for (const [id, n] of Object.entries(raw.privileges)) if (isDiscoveryId(id) && !discoveryById(id)?.repeatable && count(n) > 0) privileges[id] = 1;
    if (Object.keys(privileges).length > 0) ledger.privileges = privileges;
  }
  if (count(raw.goldenCount) > 0) ledger.goldenCount = count(raw.goldenCount);
  if (count(raw.heraldCount) > 0) ledger.heraldCount = count(raw.heraldCount);
  if (Array.isArray(raw.gamesEver)) {
    const ids = [...new Set(raw.gamesEver.filter(validId))].sort().slice(0, GAMES_EVER_LIMIT);
    if (ids.length > 0) ledger.gamesEver = ids;
  }
  if (isRecord(raw.xmas)) {
    const xmas: Record<string, { doors: number; feasts: number }> = {};
    for (const [year, log] of Object.entries(raw.xmas)) {
      if (!/^\d{4}$/.test(year) || !isRecord(log)) continue;
      const doors = count(log.doors) & 0xffffff;
      const feasts = count(log.feasts) & 0b11;
      if (doors > 0 || feasts > 0) xmas[year] = { doors, feasts };
    }
    if (Object.keys(xmas).length > 0) ledger.xmas = pruneXmas(xmas);
  }
  if (count(raw.starCount) > 0) ledger.starCount = count(raw.starCount);
  const crib = count(raw.crib) & CRIB_BITS;
  if (crib > 0) ledger.crib = crib;
  const santa = Math.min(SANTA_MAX, count(raw.santa));
  if (santa > 0) ledger.santa = santa;
  if (Array.isArray(raw.shop)) {
    const keys = [...new Set(raw.shop.filter((key): key is string => typeof key === 'string' && /^[a-z]{3,8}:[a-z]{2,16}$/.test(key)))].slice(0, SHOP_OWNED_LIMIT);
    if (keys.length > 0) ledger.shop = keys;
  }
  const treats = count(raw.treats) & TREAT_BITS;
  if (treats > 0) ledger.treats = treats;
  const rank = Math.min(MAX_ERA, count(raw.rank));
  if (rank > 0) ledger.rank = rank;
  const kept = sanitizeKept(raw.kept);
  if (kept) ledger.kept = kept;
  return ledger;
}

/** Aus früheren Abschnitten (#843); `undefined`, wenn nichts da ist. */
function sanitizeKept(raw: unknown): Kept | undefined {
  if (!isRecord(raw)) return undefined;
  const kept: Kept = { earned: amount(raw.earned), clicks: count(raw.clicks), bought: {}, upgrades: {}, guilds: {} };
  if (isRecord(raw.bought)) {
    for (const [id, n] of Object.entries(raw.bought)) if (isBuildingId(id) && count(n) > 0) kept.bought[id as BuildingId] = Math.min(BOUGHT_MAX, count(n));
  }
  if (isRecord(raw.upgrades)) {
    for (const [id, n] of Object.entries(raw.upgrades)) if (isUpgradeId(id) && count(n) > 0) kept.upgrades[id] = 1;
  }
  if (isRecord(raw.guilds)) {
    for (const g of GUILDS) if (count(raw.guilds[g.id]) > 0) kept.guilds[g.id] = 1;
  }
  const empty = kept.earned === 0 && kept.clicks === 0 && Object.keys(kept.bought).length + Object.keys(kept.upgrades).length + Object.keys(kept.guilds).length === 0;
  return empty ? undefined : kept;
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
  if (typeof raw.resetAt === 'number' && Number.isFinite(raw.resetAt) && raw.resetAt > 0) state.resetAt = Math.floor(raw.resetAt);
  return state;
}
