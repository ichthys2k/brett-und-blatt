/**
 * Eingabehilfen für Geländeaufträge (#2577, Paket G4): Aus zwei Ecken und einer Höhe werden Sollpunkte. Rein und ganzzahlig;
 * was davon geht, sagt `checkOrder`.
 */
import { MAX_ORDER_POINTS, ORDER_STEP, ORDER_TOLERANCE, diagonalStep, flat, ramp, withBatter, type Cm, type HeightField, type OrderPoint, type RampSide, type TerrainOrder, type MaterialId } from '@brett-und-blatt/gelaende';

/** Ebene, Rampe, nur abtragen (`dig`) oder nur aufschütten (`dump`), beides höchstens bis zur gewählten Höhe. */
export type PlanKind = 'flat' | 'ramp' | 'dig' | 'dump';

export interface GridSpot {
  i: number;
  j: number;
}

export interface PlanShape {
  kind: PlanKind;
  a: GridSpot;
  b: GridSpot;
  /** Halbe Meter über oder unter dem Boden an der Bezugsecke: bei der Rampe der zweiten, sonst der ersten. */
  step: number;
  /** Feste Zielhöhe in halben Metern, bei der Rampe am Ende an der zweiten Ecke; dann zählt `step` nicht. */
  level?: number;
  /** Nur bei der Kippe: Was darauf darf; ohne Angabe alles. */
  only?: DumpOnly;
}

/** Wonach sich eine Kippe einschränken lässt, mit den Stoffnummern des Höhenvertrags. */
export const DUMP_ONLY = { soil: [1], clay: [2], sand: [3, 7], lime: [4] } as const satisfies Record<string, readonly MaterialId[]>;
export type DumpOnly = keyof typeof DUMP_ONLY;

/** Die Stoffe, die auf diesen Auftrag dürfen; leer = alle. */
export const dumpMaterialsOf = ({ kind, only }: PlanShape): readonly MaterialId[] => (kind === 'dump' && only ? DUMP_ONLY[only] : []);

export const PLAN_STEP: Cm = 50;

/** Das Gelände samt der Aufträge, an die eine neue Fläche anschließen kann. */
export type PlanField = HeightField & { readonly orders?: readonly TerrainOrder[] };

/** Wie hoch es an dieser Stelle werden soll, wenn schon ein offener Auftrag darauf liegt. */
export function plannedCm({ orders = [] }: PlanField, { i, j }: GridSpot): Cm | undefined {
  for (const order of orders) {
    const point = !order.done && order.targets.find((p) => p.i === i && p.j === j);
    if (point) return point.cm;
  }
  return undefined;
}

/**
 * Gehört dieser Punkt nur zur Böschung seines Auftrags? Dann darf eine angeschlossene Fläche ihn übernehmen. Erkannt an der
 * vollen Böschungsstufe zum Nachbarn, von dem aus er näher am Gelände liegt.
 */
export function isBatter(field: HeightField, { targets }: TerrainOrder, point: OrderPoint): boolean {
  const ground = field.cm(point.i, point.j);
  return targets.some((q) => {
    const di = Math.abs(q.i - point.i);
    const dj = Math.abs(q.j - point.j);
    if (di > 1 || dj > 1 || (di === 0 && dj === 0)) return false;
    return Math.abs(q.cm - point.cm) === (di && dj ? diagonalStep(ORDER_STEP) : ORDER_STEP) && Math.abs(point.cm - ground) < Math.abs(q.cm - ground);
  });
}

/**
 * Sollpunkte samt Böschung; `null` = das Rechteck ist zu groß. Wo schon ein offener Auftrag liegt, gilt dessen Höhe als Boden:
 * Eine Rampe beginnt dort, wo die Fläche daneben ankommen wird, und gemeinsame Punkte bleiben beim älteren Auftrag. Nur wo die
 * neue Fläche selbst eine andere Höhe will, überschneiden sie sich.
 */
export function planTargets(field: PlanField, { kind, a, b, step, level: fixed }: PlanShape): OrderPoint[] | null {
  if ((Math.abs(b.i - a.i) + 1) * (Math.abs(b.j - a.j) + 1) > MAX_ORDER_POINTS) return null;
  const rect = { i0: a.i, j0: a.j, i1: b.i, j1: b.j };
  const planned = new Map((field.orders ?? []).filter((o) => !o.done).flatMap((o) => o.targets.map((p) => [`${p.i},${p.j}`, p.cm] as const)));
  const ground: HeightField = { cm: (i, j) => planned.get(`${i},${j}`) ?? field.cm(i, j), surface: (i, j) => field.surface(i, j), revision: (tx, tz) => field.revision(tx, tz) };
  const inRect = (p: OrderPoint): boolean => p.i >= Math.min(a.i, b.i) && p.i <= Math.max(a.i, b.i) && p.j >= Math.min(a.j, b.j) && p.j <= Math.max(a.j, b.j);
  const joined = (points: OrderPoint[]): OrderPoint[] =>
    points.filter((p) => {
      const old = planned.get(`${p.i},${p.j}`);
      return old === undefined || (inRect(p) && Math.abs(old - p.cm) > ORDER_TOLERANCE);
    });
  const target = (ref: GridSpot): Cm => (fixed === undefined ? ground.cm(ref.i, ref.j) + step * PLAN_STEP : fixed * PLAN_STEP);
  if (kind === 'ramp') {
    const along = Math.abs(b.i - a.i) >= Math.abs(b.j - a.j);
    const side: RampSide = along ? (b.i >= a.i ? 'east' : 'west') : b.j >= a.j ? 'south' : 'north';
    return joined(withBatter(ramp(rect, ground.cm(a.i, a.j), target(b), side), ground));
  }
  const level = target(a);
  if (kind === 'flat') return joined(withBatter(flat(rect, level), ground));
  const wanted = (p: OrderPoint): boolean => (kind === 'dig' ? p.cm < ground.cm(p.i, p.j) : p.cm > ground.cm(p.i, p.j));
  return joined(withBatter(flat(rect, level).filter(wanted), ground).filter(wanted));
}
