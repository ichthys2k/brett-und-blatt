/**
 * Eingabehilfen für Geländeaufträge (#2577, Paket G4): Aus zwei Ecken und einer Höhe werden Sollpunkte. Rein und ganzzahlig;
 * was davon geht, sagt `checkOrder`.
 */
import { MAX_ORDER_POINTS, flat, ramp, withBatter, type Cm, type HeightField, type OrderPoint, type RampSide } from '@brett-und-blatt/gelaende';

/** Ebene, Rampe oder Kippe (nur aufschütten, höchstens bis zur gewählten Höhe). */
export type PlanKind = 'flat' | 'ramp' | 'dump';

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
}

export const PLAN_STEP: Cm = 50;

/** Sollpunkte samt Böschung; `null` = das Rechteck ist zu groß. */
export function planTargets(field: HeightField, { kind, a, b, step }: PlanShape): OrderPoint[] | null {
  if ((Math.abs(b.i - a.i) + 1) * (Math.abs(b.j - a.j) + 1) > MAX_ORDER_POINTS) return null;
  const rect = { i0: a.i, j0: a.j, i1: b.i, j1: b.j };
  if (kind === 'ramp') {
    const along = Math.abs(b.i - a.i) >= Math.abs(b.j - a.j);
    const side: RampSide = along ? (b.i >= a.i ? 'east' : 'west') : b.j >= a.j ? 'south' : 'north';
    return withBatter(ramp(rect, field.cm(a.i, a.j), field.cm(b.i, b.j) + step * PLAN_STEP, side), field);
  }
  const level = field.cm(a.i, a.j) + step * PLAN_STEP;
  if (kind === 'flat') return withBatter(flat(rect, level), field);
  const raised = (p: OrderPoint): boolean => p.cm > field.cm(p.i, p.j);
  return withBatter(flat(rect, level).filter(raised), field).filter(raised);
}
