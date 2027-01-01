/**
 * Eingabehilfen für Geländeaufträge (#2577, Paket G4): Aus zwei Ecken und einer Höhe werden Sollpunkte. Rein und ganzzahlig;
 * was davon geht, sagt `checkOrder`.
 */
import { MAX_ORDER_POINTS, flat, ramp, withBatter, type Cm, type HeightField, type OrderPoint, type RampSide } from '@brett-und-blatt/gelaende';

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
}

export const PLAN_STEP: Cm = 50;

/** Sollpunkte samt Böschung; `null` = das Rechteck ist zu groß. */
export function planTargets(field: HeightField, { kind, a, b, step, level: fixed }: PlanShape): OrderPoint[] | null {
  if ((Math.abs(b.i - a.i) + 1) * (Math.abs(b.j - a.j) + 1) > MAX_ORDER_POINTS) return null;
  const rect = { i0: a.i, j0: a.j, i1: b.i, j1: b.j };
  const target = (ref: GridSpot): Cm => (fixed === undefined ? field.cm(ref.i, ref.j) + step * PLAN_STEP : fixed * PLAN_STEP);
  if (kind === 'ramp') {
    const along = Math.abs(b.i - a.i) >= Math.abs(b.j - a.j);
    const side: RampSide = along ? (b.i >= a.i ? 'east' : 'west') : b.j >= a.j ? 'south' : 'north';
    return withBatter(ramp(rect, field.cm(a.i, a.j), target(b), side), field);
  }
  const level = target(a);
  if (kind === 'flat') return withBatter(flat(rect, level), field);
  const wanted = (p: OrderPoint): boolean => (kind === 'dig' ? p.cm < field.cm(p.i, p.j) : p.cm > field.cm(p.i, p.j));
  return withBatter(flat(rect, level).filter(wanted), field).filter(wanted);
}
