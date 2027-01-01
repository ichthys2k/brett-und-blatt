/**
 * Geländeaufträge abarbeiten (Paket G5): Aus den Aufträgen wird je Aufruf genau ein Handgriff, und jeder ändert Boden und
 * Erdhaufen im selben Schritt. So liegt nie etwas unterwegs, und Neuladen ändert nichts. Wer die Handgriffe ausführt und wie
 * schnell (Arbeiter, Lasttiere), bestimmt der Aufrufer; hier steht nur, was als Nächstes dran ist.
 *
 * Aushub kommt als Erdhaufen an den Rand des Auftrags und wird von dort verschüttet oder ins Lager getragen. Gegraben wird nur,
 * solange eine Aufschüttung (auch eine Kippe) noch Platz für den Stoff hat oder ein Lager ihn nimmt (`keeps`; Erde nimmt keines). Rein, ohne three und DOM.
 */
import { ORDER_TOLERANCE, UNITS_PER_WARE, type MaterialId, type TerrainOrder } from '@brett-und-blatt/gelaende';
import type { SoilHeap } from '@brett-und-blatt/werkort';
import type { WildTree } from './wild';

export interface OrderJob {
  order: string;
  kind: 'fell' | 'dig' | 'dump';
  i: number;
  j: number;
  /** Einheiten beim Graben und Schütten, beim Fällen 0. */
  units: number;
  /** Nur beim Schütten: der Stoff und der Haufen, von dem er kommt. */
  from?: SoilHeap;
  /** Nur beim Fällen. */
  tree?: WildTree;
}

/**
 * `ready`: hier gibt es zu tun. `no-destination`: „Wohin mit der Erde?“. `no-material`: „Es fehlt Erde“. `blocked`: Was fehlt,
 * liegt an gesperrten Punkten.
 */
export type OrderState = 'done' | 'paused' | 'ready' | 'no-destination' | 'no-material' | 'blocked';

/** Was die Regeln vom Werkort wissen müssen. */
export interface OrderSite {
  cm(i: number, j: number): number;
  /** Oberster Stoff, wo eine eigene Grube liegt. */
  top(i: number, j: number): MaterialId | null;
  /** Kann hier niemand arbeiten (Schutz, Station, Auftrag der Leute, Baum, Erz ohne passende Hacke)? */
  blocked(kind: 'dig' | 'dump', i: number, j: number): boolean;
  /** Fällbare Bäume an diesem Punkt, die noch stehen. */
  trees(i: number, j: number): readonly WildTree[];
  /** Nimmt ein Lager diesen Stoff? Dann wird auch gegraben, wenn ihn keine Aufschüttung braucht. */
  keeps?(material: MaterialId, i: number, j: number): boolean;
}

/** Womit gerade geplant wird, wenn mehrere zugleich arbeiten; ohne diese Angabe gilt alles. */
export interface OrderScope {
  /** Haufen, aus denen geholt werden darf, mit dem, was dort noch niemandem versprochen ist. */
  soil: readonly SoilHeap[];
  /** Kommt dieser Handgriff an diesem Punkt infrage? */
  free(kind: OrderJob['kind'], i: number, j: number): boolean;
  /** Aufträge, an denen schon so viele arbeiten, wie sie haben dürfen. */
  full?: ReadonlySet<string>;
}

interface Open {
  order: TerrainOrder;
  cuts: { i: number; j: number; over: number }[];
  fills: { i: number; j: number; over: number }[];
  /** Fehlende Einheiten an gesperrten Punkten. */
  shut: number;
}

const accepts = (order: TerrainOrder, material: MaterialId): boolean => order.dumpMaterials.length === 0 || order.dumpMaterials.includes(material);
const byPlace = (a: { i: number; j: number }, b: { i: number; j: number }): number => a.j - b.j || a.i - b.i;

function survey(order: TerrainOrder, site: OrderSite): Open {
  const open: Open = { order, cuts: [], fills: [], shut: 0 };
  for (const { i, j, cm } of order.targets) {
    const over = site.cm(i, j) - cm;
    if (Math.abs(over) <= ORDER_TOLERANCE) continue;
    if (site.blocked(over > 0 ? 'dig' : 'dump', i, j)) open.shut += Math.abs(over);
    else (over > 0 ? open.cuts : open.fills).push({ i, j, over });
  }
  // Erst der höchste Überstand, dann das tiefste Loch, bei Gleichstand nach `j`, `i` (wie `openWork`).
  open.cuts.sort((a, b) => b.over - a.over || byPlace(a, b));
  open.fills.sort((a, b) => a.over - b.over || byPlace(a, b));
  return open;
}

/** Offene Aufträge in der Reihenfolge, in der sie drankommen: Vorrang, dann wer selbst noch abträgt, dann das Alter. */
function ranked(orders: readonly TerrainOrder[], site: OrderSite): Open[] {
  return orders
    .filter((o) => !o.done && !o.paused)
    .map((o) => survey(o, site))
    .sort((a, b) => b.order.prio - a.order.prio || Number(b.cuts.length > 0) - Number(a.cuts.length > 0));
}

/** So viele Einheiten dieses Stoffs werden noch gebraucht, über alle Aufträge und abzüglich dessen, was schon bereitliegt. */
function demand(all: readonly Open[], soil: readonly SoilHeap[], material: MaterialId): number {
  const takers = all.filter((o) => accepts(o.order, material));
  const wanted = takers.reduce((sum, o) => sum + o.fills.reduce((n, p) => n - p.over, 0), 0);
  return wanted - soil.reduce((sum, h) => (takers.some((o) => accepts(o.order, h[2])) ? sum + h[3] : sum), 0);
}

/** So viele Einheiten dürfen jetzt ausgehoben werden: für Aufschüttungen, sonst fürs Lager. */
function wanted(all: readonly Open[], soil: readonly SoilHeap[], site: OrderSite, material: MaterialId, i: number, j: number): number {
  const needed = demand(all, soil, material);
  return needed > 0 ? needed : site.keeps?.(material, i, j) ? UNITS_PER_WARE : 0;
}

/** So viele Einheiten dieses Stoffs liegen in Haufen übrig, die keine Aufschüttung braucht. */
export function spareUnits(orders: readonly TerrainOrder[], soil: readonly SoilHeap[], site: OrderSite, material: MaterialId): number {
  const there = soil.reduce((n, h) => (h[2] === material ? n + h[3] : n), 0);
  const all = ranked(orders, site);
  // Nimmt kein offener Auftrag den Stoff mehr, ist alles übrig.
  return all.some((o) => accepts(o.order, material) && o.fills.length > 0) ? Math.max(0, Math.min(there, -demand(all, soil, material))) : there;
}

function jobOf(o: Open, all: readonly Open[], soil: readonly SoilHeap[], site: OrderSite): OrderJob | null {
  const order = o.order.id;
  // Bäume zuerst: Unter einem Stamm wird weder gegraben noch geschüttet.
  for (const { i, j } of [...o.cuts, ...o.fills]) {
    const tree = site.trees(i, j)[0];
    if (tree) return { order, kind: 'fell', i, j, units: 0, tree };
  }
  const fill = o.fills[0];
  if (fill) {
    const from = soil.find((h) => accepts(o.order, h[2]));
    if (from) return { order, kind: 'dump', i: fill.i, j: fill.j, units: Math.min(-fill.over, UNITS_PER_WARE, from[3]), from };
  }
  for (const { i, j, over } of o.cuts) {
    const material = site.top(i, j);
    if (material === null) continue;
    const units = Math.min(over, UNITS_PER_WARE, wanted(all, soil, site, material, i, j));
    if (units > 0) return { order, kind: 'dig', i, j, units };
  }
  return null;
}

/** Der nächste Handgriff; `null` = gerade ist nichts zu tun. */
export function nextOrderJob(orders: readonly TerrainOrder[], soil: readonly SoilHeap[], site: OrderSite, full?: ReadonlySet<string>): OrderJob | null {
  const all = ranked(orders, site);
  for (const open of all) {
    if (full?.has(open.order.id)) continue;
    const job = jobOf(open, all, soil, site);
    if (job) return job;
  }
  return null;
}

/** Dieselben Regeln, aber nur für das, was `scope` zulässt. Wer nicht fällt, lässt auch den Boden unter dem Baum. */
export const scopedSite = (site: OrderSite, { free }: OrderScope): OrderSite => ({
  ...site,
  blocked: (kind, i, j) => !free(kind, i, j) || (!free('fell', i, j) && site.trees(i, j).length > 0) || site.blocked(kind, i, j),
  trees: (i, j) => (free('fell', i, j) ? site.trees(i, j) : []),
});

/** Ein früher geplanter Handgriff, wie er jetzt noch geht; `null` = hinfällig, weil sich Boden, Haufen oder Aufträge geändert haben. */
export function renewJob({ order: id, kind, i, j, units, from: planned }: OrderJob, orders: readonly TerrainOrder[], soil: readonly SoilHeap[], site: OrderSite): OrderJob | null {
  const order = orders.find((o) => o.id === id && !o.done && !o.paused);
  const point = order?.targets.find((p) => p.i === i && p.j === j);
  if (!order || !point) return null;
  const over = site.cm(i, j) - point.cm;
  if (Math.abs(over) <= ORDER_TOLERANCE) return null;
  const tree = site.trees(i, j)[0];
  if (kind === 'fell') return tree ? { order: id, kind, i, j, units: 0, tree } : null;
  if (tree || over > 0 !== (kind === 'dig') || site.blocked(kind, i, j)) return null;
  if (kind === 'dump') {
    const from = soil.find((h) => h[0] === planned?.[0] && h[1] === planned[1] && h[2] === planned[2]);
    return from && accepts(order, from[2]) ? { order: id, kind, i, j, units: Math.min(-over, UNITS_PER_WARE, units, from[3]), from } : null;
  }
  const material = site.top(i, j);
  const n = material === null ? 0 : Math.min(over, UNITS_PER_WARE, wanted(ranked(orders, site), soil, site, material, i, j));
  return n > 0 ? { order: id, kind, i, j, units: n } : null;
}

export function orderState(order: TerrainOrder, orders: readonly TerrainOrder[], soil: readonly SoilHeap[], site: OrderSite): OrderState {
  if (order.done) return 'done';
  if (order.paused) return 'paused';
  const all = ranked(orders, site);
  const open = all.find((o) => o.order.id === order.id) ?? survey(order, site);
  if (jobOf(open, all, soil, site)) return 'ready';
  if (open.cuts.length > 0) return 'no-destination';
  if (open.fills.length > 0) return 'no-material';
  return open.shut > 0 ? 'blocked' : 'ready';
}

/** Wer unter einem Gleis graben oder planen will. */
export const RAIL_KEEPS = 'Hier liegt dein Gleis. Der Boden darunter bleibt, sonst entgleist der Zug. Bau das Gleis erst ab.';

/** Wohin der Aushub eines Auftrags kommt: an den Rasterpunkt links neben seinem ersten Sollpunkt. */
export const heapSpot = (order: TerrainOrder): { i: number; j: number } => ({ i: order.targets[0]!.i - 1, j: order.targets[0]!.j });
