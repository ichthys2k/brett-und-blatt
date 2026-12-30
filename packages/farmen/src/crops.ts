/**
 * Säen und Ernten auf gehackten Feldern. Einmal gesät, wächst die Pflanze nach jeder Ernte wieder nach; nichts verwelkt. Gerechnet
 * wird aus der Uhrzeit, also auch während niemand spielt. Die Ernte liegt auf dem Hofstapel. Ein Brunnen in der Nähe lässt
 * Felder schneller wachsen, Dung aus einem belebten Gehege verdoppelt die Ernte, und Bienenkörbe geben Honig und Wachs,
 * wenn Flachs oder Krapp in der Nähe blühen. Alles reines JSON.
 */
import { cellKey, inArea, type CellKey, type FarmArea, type FarmCells } from './cells';
import { cellGround, FIELD_MAX_RISE, type FarmGround } from './ground';

/** Schlüssel wie die Waren der Fabrik (Rezepte von `farm-field`). */
export type CropKind = 'grain' | 'flax' | 'madder';
export const CROPS: Readonly<Record<CropKind, string>> = { grain: 'Korn', flax: 'Flachs', madder: 'Krapp' };
const KINDS = Object.keys(CROPS) as CropKind[];

/** `since`: gesät oder zuletzt geerntet (Millisekunden). */
export interface Crop {
  kind: CropKind;
  since: number;
}

/** Was auf dem Hofstapel liegen kann. */
export type Product = CropKind | 'honey' | 'wax';
export const PRODUCTS: Readonly<Record<Product, string>> = { ...CROPS, honey: 'Honig', wax: 'Wachs' };
const PRODUCT_KINDS = Object.keys(PRODUCTS) as Product[];

export interface Plot {
  crops: Readonly<Record<CellKey, Crop>>;
  /** Hofstapel: geerntete Waren je Sorte. */
  stack: Readonly<Partial<Record<Product, number>>>;
  /** Bienenkörbe: seit wann sie sammeln. */
  hives?: Readonly<Record<CellKey, number>>;
}

export const EMPTY_PLOT: Plot = { crops: {}, stack: {} };
/** Von der Saat bis zur Ernte. Startwert für die Probe. */
export const GROW_MS = 90_000;

/** Mit Wasser geht es schneller. */
export const WATERED_GROW_MS = 60_000;
export const HONEY_MS = 180_000;
/** So weit (Meter, auch schräg) wirken Brunnen und nasser Grund, der Dung eines Geheges und die Blüten für die Bienen. */
export const WATER_REACH = 4;
export const DUNG_REACH = 8;
export const FLOWER_REACH = 6;

/** 0 gesät, 1 halb hoch, 2 reif. */
export function cropStage({ since }: Crop, now: number, grow = GROW_MS): 0 | 1 | 2 {
  const age = now - since;
  return age >= grow ? 2 : age >= grow / 3 ? 1 : 0;
}

const xz = (key: string): [number, number] => key.split(',').map(Number) as [number, number];

export function watered(cells: FarmCells, ground: FarmGround, x: number, z: number): boolean {
  for (let dz = -WATER_REACH; dz <= WATER_REACH; dz++) {
    for (let dx = -WATER_REACH; dx <= WATER_REACH; dx++) {
      if (cells[cellKey(x + dx, z + dz)] === 'well' || cellGround(ground, x + dx, z + dz).wet) return true;
    }
  }
  return false;
}

/** Wachszeit je Feld für diesen Stand. */
export const growTimes = (cells: FarmCells, ground: FarmGround) => (key: CellKey): number => (watered(cells, ground, ...xz(key)) ? WATERED_GROW_MS : GROW_MS);

/** Blühen Flachs oder Krapp in der Nähe? Korn hilft den Bienen nicht. */
export function flowersNear({ crops }: Plot, x: number, z: number): boolean {
  return Object.entries(crops).some(([key, crop]) => {
    const [cx, cz] = xz(key);
    return crop.kind !== 'grain' && Math.abs(cx - x) <= FLOWER_REACH && Math.abs(cz - z) <= FLOWER_REACH;
  });
}

/** Wann sich das nächste Bild ändert; `null` = alles ist reif. */
export function nextStageAt({ crops, hives = {} }: Plot, now: number, grow: (key: CellKey) => number = () => GROW_MS): number | null {
  let next = Infinity;
  for (const [key, crop] of Object.entries(crops)) {
    const ms = grow(key as CellKey);
    const at = [crop.since + ms / 3, crop.since + ms].find((t) => t > now);
    if (at !== undefined && at < next) next = at;
  }
  for (const since of Object.values(hives)) if (since + HONEY_MS > now && since + HONEY_MS < next) next = since + HONEY_MS;
  return next === Infinity ? null : next;
}

export type TendRefusal = 'unusable' | 'flowers';

export interface Tending {
  cells: FarmCells;
  plot: Plot;
  area: FarmArea;
  ground: FarmGround;
  /** Was auf ein leeres Feld gesät wird. */
  seed: CropKind;
  aim: { x: number; z: number };
  now: number;
  /** Liegt das Feld bei einem Gehege mit Tieren? */
  manured?: boolean;
}

/** Ein Handgriff am Feld: Reifes ernten, Leeres besäen. Wachsendes bleibt, so läuft man Reihen ab. */
export function tend({ cells, plot, area, ground, seed, aim, now, manured = false }: Tending): { plot: Plot; refusal: TendRefusal | null } {
  const x = Math.floor(aim.x);
  const z = Math.floor(aim.z);
  const key = cellKey(x, z);
  const crop = plot.crops[key];
  if (cells[key] === 'hive' && inArea(area, x, z)) {
    const since = plot.hives?.[key];
    const restart = { ...plot.hives, [key]: now };
    if (since === undefined) return { plot: { ...plot, hives: restart }, refusal: flowersNear(plot, x, z) ? null : 'flowers' };
    if (now - since < HONEY_MS) return { plot, refusal: null };
    if (!flowersNear(plot, x, z)) return { plot, refusal: 'flowers' };
    const stack = { ...plot.stack, honey: (plot.stack.honey ?? 0) + 1, wax: (plot.stack.wax ?? 0) + 1 };
    return { plot: { ...plot, hives: restart, stack }, refusal: null };
  }
  if (cells[key] !== 'field' || !inArea(area, x, z)) return { plot, refusal: null };
  const { rise, wet, soil } = cellGround(ground, x, z);
  if (wet || !soil || rise > FIELD_MAX_RISE) return { plot, refusal: 'unusable' };
  if (crop) {
    if (cropStage(crop, now, growTimes(cells, ground)(key)) < 2) return { plot, refusal: null };
    return {
      plot: { ...plot, crops: { ...plot.crops, [key]: { kind: crop.kind, since: now } }, stack: { ...plot.stack, [crop.kind]: (plot.stack[crop.kind] ?? 0) + (manured ? 2 : 1) } },
      refusal: null,
    };
  }
  return { plot: { ...plot, crops: { ...plot.crops, [key]: { kind: seed, since: now } } }, refusal: null };
}

/** Saat geht mit ihrem Feld; der Hofstapel bleibt. */
export function prunePlot(plot: Plot, cells: FarmCells): Plot {
  const all = Object.entries(plot.crops);
  const kept = all.filter(([key]) => cells[key as CellKey] === 'field');
  const hives = Object.entries(plot.hives ?? {});
  const standing = hives.filter(([key]) => cells[key as CellKey] === 'hive');
  if (kept.length === all.length && standing.length === hives.length) return plot;
  return { ...plot, crops: Object.fromEntries(kept), ...(plot.hives ? { hives: Object.fromEntries(standing) } : {}) };
}

/** Prüft einen Stand aus fremden Daten. */
export function validPlot(v: unknown, area: FarmArea): v is Plot {
  const record = (o: unknown): o is Record<string, unknown> => typeof o === 'object' && o !== null && !Array.isArray(o);
  if (!record(v) || !record(v.crops) || !record(v.stack)) return false;
  const crops = Object.entries(v.crops).every(([key, crop]) => {
    const [x, z] = key.split(',').map(Number) as [number, number];
    return Number.isInteger(x) && Number.isInteger(z) && key === cellKey(x, z) && inArea(area, x, z)
      && record(crop) && KINDS.includes(crop.kind as CropKind) && Number.isFinite(crop.since);
  });
  const hives = v.hives === undefined || (record(v.hives) && Object.entries(v.hives).every(([key, since]) => {
    const [x, z] = xz(key);
    return Number.isInteger(x) && Number.isInteger(z) && key === cellKey(x, z) && inArea(area, x, z) && Number.isFinite(since);
  }));
  return crops && hives && Object.entries(v.stack).every(([kind, n]) => PRODUCT_KINDS.includes(kind as Product) && Number.isInteger(n) && (n as number) >= 0);
}

export const TEND_TEXT: Record<TendRefusal, string> = {
  unusable: 'Hier wächst nichts mehr. Ebne den Boden.',
  flowers: 'Die Bienen brauchen Blüten: Säe Flachs oder Krapp in der Nähe.',
};

/** Reife Felder und Hofstapel in einem Satz, `null` = nichts gesät und nichts geerntet. */
export function plotSummary({ crops, stack, hives = {} }: Plot, now: number, grow: (key: CellKey) => number = () => GROW_MS): string | null {
  const parts: string[] = [];
  const all = Object.entries(crops);
  const ripe = all.filter(([key, c]) => cropStage(c, now, grow(key as CellKey)) === 2).length;
  if (ripe > 0) parts.push(`${ripe === 1 ? '1 Feld ist' : `${ripe} Felder sind`} reif`);
  else if (all.length > 0) parts.push('Die Saat wächst');
  const full = Object.values(hives).filter((since) => now - since >= HONEY_MS).length;
  if (full > 0) parts.push(`${full === 1 ? '1 Bienenkorb ist' : `${full} Bienenkörbe sind`} voll`);
  const stored = PRODUCT_KINDS.flatMap((k) => (stack[k] ? [`${stack[k]} ${PRODUCTS[k]}`] : []));
  if (stored.length > 0) parts.push(`Hofstapel: ${stored.join(', ')}`);
  return parts.length > 0 ? `${parts.join('. ')}.` : null;
}
