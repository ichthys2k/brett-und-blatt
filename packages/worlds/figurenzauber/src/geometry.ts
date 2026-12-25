/**
 * Sicht und Abstände in 3D gegen Kästen. Bewusst eigenständig: `sightLine` aus Schneegestöber hängt an dessen Karte
 * (Gelände, Bäume) und lässt Kästen vom Boden aufragen; hier zählen Unter- und Oberkante (Brücken, Stockwerke).
 */
import type { FzBox, FzMap } from './map';
import type { Vec3 } from './types';

export const distance = (a: Vec3, b: Vec3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Schneidet die Strecke `a`–`b` den Kasten? (Schnitt je Achse.) */
export function segmentHitsBox(a: Vec3, b: Vec3, box: FzBox): boolean {
  const lo = [box.x - box.w / 2, box.y, box.z - box.d / 2];
  const hi = [box.x + box.w / 2, box.y + box.h, box.z + box.d / 2];
  let t0 = 0;
  let t1 = 1;
  for (let axis = 0; axis < 3; axis += 1) {
    const from = a[axis]!;
    const dir = b[axis]! - from;
    if (Math.abs(dir) < 1e-9) {
      if (from <= lo[axis]! || from >= hi[axis]!) return false;
      continue;
    }
    const p = (lo[axis]! - from) / dir;
    const q = (hi[axis]! - from) / dir;
    t0 = Math.max(t0, Math.min(p, q));
    t1 = Math.min(t1, Math.max(p, q));
    if (t0 >= t1) return false;
  }
  return true;
}

export const sightClear = (a: Vec3, b: Vec3, boxes: readonly FzBox[]): boolean => !boxes.some((box) => segmentHitsBox(a, b, box));

/** Höchste Oberkante unter dem Punkt – dorthin fallen Figuren und Laternen. */
export function groundBelow(map: FzMap, pos: Vec3): Vec3 {
  let y = map.bounds.min[1];
  for (const b of map.solids) {
    const top = b.y + b.h;
    if (top <= pos[1] + 0.1 && top > y && Math.abs(pos[0] - b.x) <= b.w / 2 && Math.abs(pos[2] - b.z) <= b.d / 2) y = top;
  }
  return [pos[0], y, pos[2]];
}
