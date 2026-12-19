import { PLANTS, isPlantId, type PlantId } from './plants';
import { recipeById } from './recipes';
import { PRODUCTS, stationById } from './stations';
import { PLOTS_MAX, STATE_VERSION, createHof, type HofLedger, type HofState, type Plot } from './state';

/*
 * Abgleich des Hofs zwischen Geräten: Zähler je Gerät der größere Wert, Beete die jüngste Änderung. Kommutativ, assoziativ und
 * idempotent, wie bei Brezelbach. Zwei Geräte, die dasselbe Beet gleichzeitig ernten, bekommen die Ernte beide gutgeschrieben
 * (die Zähler wachsen nur); das ist gewollt großzügig und kommt selten vor.
 */

const maxRecord = <K extends string>(a: Partial<Record<K, number>>, b: Partial<Record<K, number>>): Partial<Record<K, number>> => {
  const out: Partial<Record<K, number>> = {};
  for (const key of new Set([...Object.keys(a), ...Object.keys(b)]) as Set<K>) {
    const n = Math.max(a[key] ?? 0, b[key] ?? 0);
    if (n > 0) out[key] = n;
  }
  return out;
};

function mergeLedger(a: HofLedger | undefined, b: HofLedger | undefined): HofLedger {
  return {
    waterEarned: Math.max(a?.waterEarned ?? 0, b?.waterEarned ?? 0),
    waterUsed: Math.max(a?.waterUsed ?? 0, b?.waterUsed ?? 0),
    waterDays: maxRecord(a?.waterDays ?? {}, b?.waterDays ?? {}) as Record<string, number>,
    harvested: maxRecord<PlantId>(a?.harvested ?? {}, b?.harvested ?? {}),
    spent: maxRecord<PlantId>(a?.spent ?? {}, b?.spent ?? {}),
    crossed: (a?.crossed ?? 0) | (b?.crossed ?? 0),
    ...(a?.produced || b?.produced ? { produced: maxRecord(a?.produced ?? {}, b?.produced ?? {}) } : {}),
    ...(a?.usedProducts || b?.usedProducts ? { usedProducts: maxRecord(a?.usedProducts ?? {}, b?.usedProducts ?? {}) } : {}),
    ...(a?.cooked || b?.cooked ? { cooked: Object.fromEntries([...new Set([...Object.keys(a?.cooked ?? {}), ...Object.keys(b?.cooked ?? {})])].map((id) => [id, 1 as const])) } : {}),
    album: (a?.album ?? 0) | (b?.album ?? 0),
    ...((a?.gardenAlbum ?? 0) | (b?.gardenAlbum ?? 0) ? { gardenAlbum: (a?.gardenAlbum ?? 0) | (b?.gardenAlbum ?? 0) } : {}),
  };
}

export function mergeHof(a: HofState, b: HofState): HofState {
  const devices: Record<string, HofLedger> = {};
  for (const id of new Set([...Object.keys(a.devices), ...Object.keys(b.devices)])) devices[id] = mergeLedger(a.devices[id], b.devices[id]);
  const plots: Record<string, Plot> = {};
  for (const key of new Set([...Object.keys(a.plots), ...Object.keys(b.plots)])) {
    const x = a.plots[key];
    const y = b.plots[key];
    plots[key] = x && y ? { ...newer(x, y) } : { ...(x ?? y!) };
  }
  const stations: Record<string, { startedAt?: number; at: number }> = {};
  for (const key of new Set([...Object.keys(a.stations ?? {}), ...Object.keys(b.stations ?? {})])) {
    const x = a.stations?.[key];
    const y = b.stations?.[key];
    stations[key] = x && y ? { ...newer(x, y) } : { ...(x ?? y!) };
  }
  return { version: STATE_VERSION, devices, plots, ...(Object.keys(stations).length > 0 ? { stations } : {}) };
}

/** Der jüngere Eintrag gewinnt; bei gleichem Zeitstempel entscheidet der Text, damit der Abgleich kommutativ bleibt (PKG-9). */
function newer<T extends { at: number }>(x: T, y: T): T {
  if (y.at !== x.at) return y.at > x.at ? y : x;
  return JSON.stringify(y) > JSON.stringify(x) ? y : x;
}

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const count = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

/** Macht aus fremden oder alten Daten einen gültigen Stand (kaputtes wird verworfen, nichts wirft). */
export function sanitizeHof(raw: unknown): HofState {
  const state = createHof();
  if (!isRecord(raw)) return state;
  if (isRecord(raw.devices)) {
    for (const [id, value] of Object.entries(raw.devices).slice(0, 20)) {
      if (!isRecord(value)) continue;
      const harvested: Partial<Record<PlantId, number>> = {};
      const spent: Partial<Record<PlantId, number>> = {};
      for (const p of PLANTS) {
        const h = isRecord(value.harvested) ? count(value.harvested[p.id]) : 0;
        const s = isRecord(value.spent) ? count(value.spent[p.id]) : 0;
        if (h > 0) harvested[p.id] = h;
        if (s > 0) spent[p.id] = s;
      }
      const waterDays: Record<string, number> = {};
      if (isRecord(value.waterDays)) {
        for (const [day, n] of Object.entries(value.waterDays).slice(-14)) if (/^\d{4}-\d{2}-\d{2}$/.test(day) && count(n) > 0) waterDays[day] = count(n);
      }
      const products = (v: unknown): Partial<Record<'mehl' | 'honig' | 'eier', number>> => {
        const out: Partial<Record<'mehl' | 'honig' | 'eier', number>> = {};
        if (isRecord(v)) for (const p of PRODUCTS) if (count(v[p.id]) > 0) out[p.id] = count(v[p.id]);
        return out;
      };
      const produced = products(value.produced);
      const usedProducts = products(value.usedProducts);
      const cooked: Record<string, 1> = {};
      if (isRecord(value.cooked)) for (const id of Object.keys(value.cooked)) if (recipeById(id) && count(value.cooked[id]) > 0) cooked[id] = 1;
      const mask = (v: unknown): number => count(v) & ((1 << PLANTS.length) - 1);
      state.devices[id.slice(0, 40)] = { waterEarned: count(value.waterEarned), waterUsed: count(value.waterUsed), waterDays, harvested, spent, crossed: mask(value.crossed), album: mask(value.album), ...(mask(value.gardenAlbum) ? { gardenAlbum: mask(value.gardenAlbum) } : {}), ...(Object.keys(cooked).length > 0 ? { cooked } : {}), ...(Object.keys(produced).length > 0 ? { produced } : {}), ...(Object.keys(usedProducts).length > 0 ? { usedProducts } : {}) };
    }
  }
  if (isRecord(raw.plots)) {
    for (const [key, value] of Object.entries(raw.plots)) {
      const index = Number(key);
      if (!Number.isInteger(index) || index < 0 || index >= PLOTS_MAX || !isRecord(value)) continue;
      const at = count(value.at);
      if (isPlantId(value.plant) && count(value.sownAt) > 0) state.plots[key] = { plant: value.plant, sownAt: count(value.sownAt), watered: count(value.watered), at };
      else state.plots[key] = { at };
    }
  }
  if (isRecord(raw.stations)) {
    const stations: Record<string, { startedAt?: number; at: number }> = {};
    for (const [id, value] of Object.entries(raw.stations)) {
      if (!stationById(id) || !isRecord(value)) continue;
      stations[id] = count(value.startedAt) > 0 ? { startedAt: count(value.startedAt), at: count(value.at) } : { at: count(value.at) };
    }
    if (Object.keys(stations).length > 0) state.stations = stations;
  }
  return state;
}

/** Gleiche Stände (ohne Rücksicht auf die Reihenfolge der Schlüssel); für den Abgleich, damit nichts unnötig geschrieben wird. */
export function sameHof(a: HofState, b: HofState): boolean {
  const canon = (s: HofState): string => JSON.stringify(s, (_k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([x], [y]) => x.localeCompare(y))) : v));
  return canon(a) === canon(b);
}
