/**
 * Geländeaufträge: Die Sollhöhe je Rasterpunkt ist der Auftrag, Ebene, Rampe und Böschung sind nur Eingabehilfen. Der Fortschritt
 * wird aus dem Gelände gelesen, nicht gezählt. Hier wird nichts geändert; wer ausführt, macht aus `openWork` `TerrainCommand`s.
 * Orte sind Rasterpunkte der Welt `(i, j)`. Alles rechnet in ganzen Zahlen und in fester Reihenfolge.
 */
import type { HeightField } from './field';
import { HEIGHT_MAX, HEIGHT_MIN, UNITS_PER_WARE, type Cm } from './grid';
import { editable, inRegion, type Region } from './layers';
import { MATERIALS, diagonalStep, type MaterialId } from './material';

/** Rasterpunkt und Sollhöhe. */
export interface OrderPoint {
  i: number;
  j: number;
  cm: Cm;
}

export interface TerrainOrder {
  /** `[a-z0-9-]{1,40}` wie `PART_ID` im Werkort. */
  id: string;
  origin: 'manual' | 'rail' | 'site';
  /** Z. B. Kennung des Gleises, sonst leer. */
  ref: string;
  /** Kürzel wie im Protokoll der Stadt, allein leer. */
  by: string;
  /** 2 = zuerst. */
  prio: 0 | 1 | 2;
  paused: boolean;
  /** Beim ersten Erreichen gesetzt (von dem, der ausführt) und bleibt. */
  done: boolean;
  /** Womit geschüttet werden darf, leer = alles. */
  dumpMaterials: readonly MaterialId[];
  /** Nach `j`, dann `i` geordnet, jede Stelle einmal. */
  targets: readonly OrderPoint[];
  /** Von einer Stützmauer gehalten. */
  walled: readonly { i: number; j: number }[];
  /** So viele Arbeiter höchstens zugleich; fehlt = so viele, wie frei sind. */
  workers?: number;
}

export const MAX_ORDER_WORKERS = 8;

export const MAX_ORDER_POINTS = 4096;
/** Offene (nicht fertige) Aufträge je Stadt. */
export const MAX_OPEN_ORDERS = 32;
/** So nah muss ein Punkt an seiner Sollhöhe sein, um als fertig zu gelten. */
export const ORDER_TOLERANCE: Cm = 5;
/**
 * Größter Unterschied zum geraden Nachbarn (2 m) in einer Sollfläche. Welcher Stoff nach dem Abtrag oben liegt, sagt `HeightField`
 * nicht; deshalb gilt die flachste Böschung aller Stoffe. So rutscht keine gültige Sollfläche wieder zu.
 */
export const ORDER_STEP: Cm = Math.min(...MATERIALS.map((m) => m.looseStep));

/** Warum ein Punkt tabu ist (z. B. aus `digRefusal`); `null` = frei. */
export type OrderBlocked<R extends string = string> = (i: number, j: number) => R | null;

export type OrderIssue<R extends string = string> =
  /** Kennung falsch, Punkte nicht geordnet oder doppelt, Höhe keine ganze Zahl in den Grenzen. */
  | { kind: 'shape' }
  | { kind: 'too-many-points' | 'too-many-orders' }
  | { kind: 'blocked'; i: number; j: number; reason: R }
  /** Außerhalb des Gebiets, auf seinem festen Rand, zu steil oder schon Teil eines anderen offenen Auftrags. */
  | { kind: 'outside' | 'edge' | 'steep' | 'overlap'; i: number; j: number };

const ORDER_ID = /^[a-z0-9-]{1,40}$/;
const NEIGHBOURS = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]] as const;

const key = (i: number, j: number): string => `${i},${j}`;
const byPlace = (a: { i: number; j: number }, b: { i: number; j: number }): number => a.j - b.j || a.i - b.i;
const reach = (di: number, dj: number, step: Cm): Cm => (di && dj ? diagonalStep(step) : step);

function wellFormed(order: TerrainOrder): boolean {
  return ORDER_ID.test(order.id) && order.targets.every((p, n) =>
    Number.isInteger(p.i) && Number.isInteger(p.j) && Number.isInteger(p.cm) && p.cm >= HEIGHT_MIN && p.cm <= HEIGHT_MAX
    && (n === 0 || byPlace(order.targets[n - 1]!, p) < 0));
}

/**
 * Mängel eines neuen oder geänderten Auftrags; leer = gültig. `region`: Gebiet, in dem gearbeitet wird; ohne sie werden
 * „außerhalb“ und „fester Rand“ nicht geprüft. `others`: die übrigen Aufträge der Stadt, fertige zählen nicht.
 */
export function checkOrder<R extends string = string>(
  order: TerrainOrder,
  ground: HeightField,
  blocked?: OrderBlocked<R>,
  { region, others = [] }: { region?: Region; others?: readonly TerrainOrder[] } = {},
): OrderIssue<R>[] {
  if (!wellFormed(order)) return [{ kind: 'shape' }];
  if (order.targets.length > MAX_ORDER_POINTS) return [{ kind: 'too-many-points' }];
  const open = others.filter((o) => o.id !== order.id && !o.done);
  const issues: OrderIssue<R>[] = [];
  if (open.length >= MAX_OPEN_ORDERS) issues.push({ kind: 'too-many-orders' });

  const foreign = new Map(open.flatMap((o) => o.targets.map((p) => [key(p.i, p.j), p.cm] as const)));
  const own = new Map(order.targets.map((p) => [key(p.i, p.j), p.cm]));
  const walled = new Set(order.walled.map((p) => key(p.i, p.j)));
  const inside = (i: number, j: number): boolean => !region || inRegion(region, i, j);

  for (const { i, j, cm } of order.targets) {
    if (!inside(i, j)) {
      issues.push({ kind: 'outside', i, j });
      continue;
    }
    if (region && !editable(region, i, j)) issues.push({ kind: 'edge', i, j });
    const reason = blocked?.(i, j) ?? null;
    if (reason !== null) issues.push({ kind: 'blocked', i, j, reason });
    if (foreign.has(key(i, j))) issues.push({ kind: 'overlap', i, j });
    const steep = NEIGHBOURS.some(([di, dj]) => {
      const at = key(i + di, j + dj);
      if (walled.has(key(i, j)) && walled.has(at)) return false;
      // Neben einem offenen Auftrag zählt, was dort entstehen wird.
      const other = own.get(at) ?? foreign.get(at) ?? (inside(i + di, j + dj) ? ground.cm(i + di, j + dj) : cm);
      return Math.abs(cm - other) > reach(di, dj, ORDER_STEP);
    });
    if (steep) issues.push({ kind: 'steep', i, j });
  }
  return issues;
}

export interface OrderProgress {
  /** Noch abzutragen bzw. aufzuschütten, in Einheiten (1 cm einer Säule, 25 = 1 Ware). */
  cutLeft: number;
  fillLeft: number;
  /** Anteil von `cutLeft + fillLeft` an gesperrten Punkten; dort kann gerade niemand arbeiten. */
  blocked: number;
  points: number;
  pointsDone: number;
  done: boolean;
}

export function orderProgress(order: TerrainOrder, field: HeightField, blocked?: OrderBlocked): OrderProgress {
  const out: OrderProgress = { cutLeft: 0, fillLeft: 0, blocked: 0, points: order.targets.length, pointsDone: 0, done: order.done };
  for (const { i, j, cm } of order.targets) {
    const over = field.cm(i, j) - cm;
    if (Math.abs(over) <= ORDER_TOLERANCE) {
      out.pointsDone++;
      continue;
    }
    if (over > 0) out.cutLeft += over;
    else out.fillLeft -= over;
    if ((blocked?.(i, j) ?? null) !== null) out.blocked += Math.abs(over);
  }
  out.done ||= out.pointsDone === out.points;
  return out;
}

export interface OrderWork {
  kind: 'dig' | 'dump';
  i: number;
  j: number;
  /** Höchstens eine Ware. */
  units: number;
  /**
   * Beim Abtragen der oberste Stoff, wo das Feld ihn kennt (auf unberührtem Boden nicht). Beim Schütten nur, wenn der Auftrag
   * genau einen Stoff erlaubt; sonst wählt, wer liefert, aus `dumpMaterials`.
   */
  material?: MaterialId;
}

/**
 * Offene Arbeit, je Punkt ein Eintrag: erst Abtrag vom höchsten Überstand, dann Auftrag vom tiefsten Loch, bei Gleichstand nach
 * `j`, `i`. Leer, wenn der Auftrag ruht oder fertig ist. Gesperrte Punkte fehlen.
 */
export function openWork(order: TerrainOrder, field: HeightField, blocked?: OrderBlocked): OrderWork[] {
  if (order.paused || order.done) return [];
  const only = order.dumpMaterials.length === 1 ? order.dumpMaterials[0] : undefined;
  return order.targets
    .map(({ i, j, cm }) => ({ i, j, over: field.cm(i, j) - cm }))
    .filter(({ i, j, over }) => Math.abs(over) > ORDER_TOLERANCE && (blocked?.(i, j) ?? null) === null)
    .sort((a, b) => Number(a.over < 0) - Number(b.over < 0) || Math.abs(b.over) - Math.abs(a.over) || byPlace(a, b))
    .map(({ i, j, over }) => {
      const material = over > 0 ? field.surface(i, j)?.material : only;
      const work: OrderWork = { kind: over > 0 ? 'dig' : 'dump', i, j, units: Math.min(Math.abs(over), UNITS_PER_WARE) };
      return material === undefined ? work : { ...work, material };
    });
}

/** Rechteck aus Rasterpunkten, beide Ecken gehören dazu; ihre Reihenfolge ist egal. */
export interface OrderRect {
  i0: number;
  j0: number;
  i1: number;
  j1: number;
}

function points(rect: OrderRect, cm: (i: number, j: number) => Cm): OrderPoint[] {
  const out: OrderPoint[] = [];
  for (let j = Math.min(rect.j0, rect.j1); j <= Math.max(rect.j0, rect.j1); j++) {
    for (let i = Math.min(rect.i0, rect.i1); i <= Math.max(rect.i0, rect.i1); i++) out.push({ i, j, cm: cm(i, j) });
  }
  return out;
}

export const flat = (rect: OrderRect, cm: Cm): OrderPoint[] => points(rect, () => cm);

/** Seite des Rechtecks; Norden = kleinstes `j`, Westen = kleinstes `i`. */
export type RampSide = 'north' | 'south' | 'west' | 'east';

/** Gleichmäßige Rampe: `toCm` liegt an der Seite `side`, `fromCm` an der gegenüber. */
export function ramp(rect: OrderRect, fromCm: Cm, toCm: Cm, side: RampSide): OrderPoint[] {
  const alongI = side === 'west' || side === 'east';
  const [a, b] = alongI ? [rect.i0, rect.i1] : [rect.j0, rect.j1];
  const low = Math.min(a, b);
  const high = Math.max(a, b);
  const end = side === 'east' || side === 'south' ? high : low;
  const start = end === high ? low : high;
  return points(rect, (i, j) => {
    const n = Math.abs((alongI ? i : j) - start);
    return high === low ? toCm : fromCm + Math.round(((toCm - fromCm) * n) / (high - low)) + 0;
  });
}

/**
 * Ergänzt die Böschung ringsum, bis sie auf das Gelände trifft: erst Dämme, dann Einschnitte. Wo das Gelände selbst steiler als
 * `ORDER_STEP` ist, kann ein Rest bleiben, den `checkOrder` meldet. Wächst sie über `MAX_ORDER_POINTS`, hört sie dort auf.
 * `field` muss auch rings um die Sollpunkte lesbar sein.
 */
export function withBatter(targets: readonly OrderPoint[], field: HeightField): OrderPoint[] {
  const fixed = new Set(targets.map((p) => key(p.i, p.j)));
  const all = new Map(targets.map((p) => [key(p.i, p.j), { ...p }]));
  // `sign` 1: Damm, fällt nach außen und hebt nur an; -1: Einschnitt, steigt und senkt nur.
  for (const sign of [1, -1]) {
    const queue = [...all.values()].sort(byPlace);
    for (let n = 0; n < queue.length && all.size <= MAX_ORDER_POINTS; n++) {
      const from = queue[n]!;
      for (const [di, dj] of NEIGHBOURS) {
        const i = from.i + di;
        const j = from.j + dj;
        const at = key(i, j);
        if (fixed.has(at)) continue;
        const cm = from.cm - sign * reach(di, dj, ORDER_STEP);
        if (sign * (cm - (all.get(at)?.cm ?? field.cm(i, j))) <= 0) continue;
        const point = { i, j, cm };
        all.set(at, point);
        queue.push(point);
      }
    }
  }
  return [...all.values()].sort(byPlace);
}
