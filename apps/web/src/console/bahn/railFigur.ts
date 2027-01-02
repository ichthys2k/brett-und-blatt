/*
 * Gleise aus der Figurensicht: Worauf zeigt das Fadenkreuz? Rein, ohne React und Zeichenfläche.
 */
import { heightAt, type LiveField } from '@brett-und-blatt/gelaende';
import type { Works } from '@brett-und-blatt/fabrik-gelaende/works';
import { Box3, Ray, Vector3 } from 'three';
import { aimAt } from '../fabrikGelaende/figurZiel';
import type { Point } from './railAim';

/** So weit reicht die Figur beim Gleisbau (Meter). */
export const RAIL_REACH = 100;
/** Ein gelber Pfeil in Metern: halbe Breite, Unterkante und Oberkante über dem Boden (`arrowMeshes`). */
const ARROW = { half: 3, low: 5.5, high: 12.5 } as const;

/** `arrows`: die Lager unter den gelben Pfeilen; wer auf einen Pfeil zielt, meint sein Lager. `null`: nichts getroffen. */
export function railTarget(works: Works, field: Pick<LiveField, 'cm'>, arrows: readonly Point[], origin: Vector3, dir: Vector3, feet: Point): Point | 'far' | null {
  const inReach = (p: Point): boolean => Math.hypot(p.x - feet.x, p.z - feet.z) <= RAIL_REACH;
  const aim = aimAt(works, origin, dir, feet, RAIL_REACH, field);
  const corner = aim && 'area' in aim ? works.hills[aim.area]!.area.corner : null;
  const at = aim && 'outside' in aim ? aim.outside : aim && 'area' in aim ? { x: corner!.x + aim.x, z: corner!.z + aim.y } : null;
  const ray = new Ray(origin, dir);
  const box = new Box3();
  const hit = new Vector3();
  let best: Point | null = null;
  // Waagrecht gemessen: Was näher liegt als der getroffene Boden, verdeckt ihn.
  let nearest = at ? Math.hypot(at.x - origin.x, at.z - origin.z) : Infinity;
  for (const arrow of arrows) {
    const y = heightAt(field, arrow.x, arrow.z);
    box.min.set(arrow.x - ARROW.half, y + ARROW.low, arrow.z - ARROW.half);
    box.max.set(arrow.x + ARROW.half, y + ARROW.high, arrow.z + ARROW.half);
    if (!inReach(arrow) || !ray.intersectBox(box, hit)) continue;
    const distance = Math.hypot(hit.x - origin.x, hit.z - origin.z);
    if (distance >= nearest) continue;
    nearest = distance;
    best = arrow;
  }
  return best ? { x: best.x, z: best.z } : at ?? (aim ? 'far' : null);
}
