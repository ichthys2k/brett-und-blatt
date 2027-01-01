/*
 * Zielen aus der Figurensicht (#2577): Worauf zeigt der Strahl durchs Fadenkreuz? Rein, ohne DOM und Zeichenfläche.
 */
import { levelOf, isHandover, BUILDING } from '@brett-und-blatt/fabrik';
import { heightAt } from '@brett-und-blatt/gelaende';
import type { Works } from '@brett-und-blatt/fabrik-gelaende/works';
import { Box3, Ray, Vector3 } from 'three';
import { heightOfType, ROOT_M } from './worldSolids';

/** Wo der Strahl den Hang trifft, in Metern der Welt. Geht in Schritten und halbiert den letzten. */
export function hitGround(field: Parameters<typeof heightAt>[0], from: Vector3, dir: Vector3, reach = 500): Vector3 | null {
  const at = new Vector3();
  const above = (t: number): number => {
    at.copy(dir).multiplyScalar(t).add(from);
    return at.y - heightAt(field, at.x, at.z);
  };
  let low = 0;
  for (let t = 1; t < reach; t += Math.max(0.5, above(t) * 0.4)) {
    if (above(t) > 0) {
      low = t;
      continue;
    }
    let high = t;
    for (let i = 0; i < 12; i++) {
      const mid = (low + high) / 2;
      if (above(mid) > 0) low = mid;
      else high = mid;
    }
    above(high);
    return at.clone();
  }
  return null;
}

/**
 * `area`, `cell`: Bauplatz und Feld; `x`, `y`: Stelle darauf in Metern ab seiner Ecke. `outside`: neben allen Plätzen, in
 * Metern der Welt. `far`: weiter weg, als die Figur reicht.
 */
export type Aim = { area: number; cell: number; x: number; y: number } | { outside: { x: number; z: number } } | { far: true };

/** Häuser verdecken den Boden dahinter; `reach` zählt waagrecht ab `feet`. `field`: der Boden, wie man ihn sieht. `null`: nichts getroffen. */
export function aimAt(works: Works, origin: Vector3, dir: Vector3, feet: { x: number; z: number }, reach: number, field: Parameters<typeof heightAt>[0] = works.field): Aim | null {
  const ray = new Ray(origin, dir);
  const box = new Box3();
  const point = new Vector3();
  let hit = hitGround(field, origin, dir);
  let nearest = hit ? hit.distanceToSquared(origin) : Infinity;
  /** Das getroffene Haus: sein Platz und seine Felder. */
  let house: { area: number; x: number; y: number; width: number; height: number } | null = null;
  for (const [area, hill] of works.hills.entries()) {
    const { corner, side } = hill.area;
    for (const b of hill.site.buildings.values()) {
      if (b.type.id === BUILDING.channel || isHandover(b.type)) continue;
      const [x, y] = [b.at % side, Math.floor(b.at / side)];
      const { width, height } = b.type;
      const floor = levelOf(hill.site, b.at, b.type) / 100;
      box.min.set(corner.x + x + 0.05, floor - ROOT_M, corner.z + y + 0.05);
      box.max.set(corner.x + x + width - 0.05, floor + heightOfType(b.type.id), corner.z + y + height - 0.05);
      if (!ray.intersectBox(box, point)) continue;
      const distance = point.distanceToSquared(origin);
      if (distance >= nearest) continue;
      nearest = distance;
      hit = point.clone();
      house = { area, x, y, width, height };
    }
  }
  if (!hit) return null;
  if (Math.hypot(hit.x - feet.x, hit.z - feet.z) > reach) return { far: true };
  for (const [area, { area: { corner, side } }] of works.hills.entries()) {
    let [x, y] = [hit.x - corner.x, hit.z - corner.z];
    if (house) {
      if (area !== house.area) continue;
      // Ein Treffer an der Hauswand zählt für die Felder des Hauses.
      x = Math.min(Math.max(x, house.x), house.x + house.width - 0.01);
      y = Math.min(Math.max(y, house.y), house.y + house.height - 0.01);
    } else if (x < 0 || y < 0 || x >= side || y >= side) continue;
    return { area, cell: Math.floor(y) * side + Math.floor(x), x, y };
  }
  return { outside: { x: hit.x, z: hit.z } };
}
