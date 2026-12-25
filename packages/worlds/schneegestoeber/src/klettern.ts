import type { LadderContact, LedgeContact, WallContact } from '@brett-und-blatt/physik3d/character';

import { blockedAt, ceilingAt, footOf, laddersNear, obstaclesNear, partsNear, type Box, type MapSpec } from './map';
import { covers, topAt } from './bau/teile';
import { BODY_HEIGHT, FIGURE_RADIUS } from './tuning';

/*
 * Klettern (#1762): Kanten und Leitern aus den Kästen und Bauteilen der Karte, damit der gemeinsame Bewegungskern hängen, hochziehen
 * und klettern kann. Rein und für jedes Gerät gleich.
 */

/** So viel Kantenhöhe über den Füßen kann man greifen (m); darunter steigt man einfach hinauf. */
const REACH_MIN = 0.55;
const REACH_MAX = 1.3;
/** So weit vor der Figur wird nach einer Wand gesucht (ab Kapselachse). */
const PROBE = FIGURE_RADIUS + 0.45;
/** Luft, die über der Kante frei sein muss, damit man sich hochziehen kann. */
const HEADROOM = BODY_HEIGHT - 0.2;

interface Solid {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  top: (x: number, z: number) => number;
}

function solidsNear(map: MapSpec, walls: readonly Box[], x: number, z: number): Solid[] {
  const out: Solid[] = [];
  const box = (b: Box): void => {
    out.push({ x0: b.x - b.w / 2, x1: b.x + b.w / 2, z0: b.z - b.d / 2, z1: b.z + b.d / 2, top: () => footOf(map, b) + b.h });
  };
  for (const b of obstaclesNear(map, x, z, PROBE)) box(b);
  for (const b of walls) box(b);
  for (const p of partsNear(map, x, z, PROBE)) out.push({ x0: p.x0, x1: p.x1, z0: p.z0, z1: p.z1, top: (px, pz) => topAt(p, px, pz) });
  return out;
}

/**
 * Greifbare Kante in Blickrichtung `(dx, dz)` (Länge 1) für eine Figur mit Füßen bei `(x, y, z)`, sonst `null`: eine Wand in Griffweite,
 * deren Oberkante im Griffbereich liegt und über der man stehen kann.
 */
export function ledgeContact(map: MapSpec, walls: readonly Box[], x: number, y: number, z: number, dx: number, dz: number): LedgeContact | null {
  let best: LedgeContact | null = null;
  for (const s of solidsNear(map, walls, x, z)) {
    const cx = Math.max(s.x0, Math.min(s.x1, x));
    const cz = Math.max(s.z0, Math.min(s.z1, z));
    const outX = x - cx;
    const outZ = z - cz;
    const alongX = Math.abs(outX) >= Math.abs(outZ);
    const dist = alongX ? Math.abs(outX) : Math.abs(outZ);
    if (dist < 0.05 || dist > PROBE) continue;
    const nx = alongX ? Math.sign(outX) : 0;
    const nz = alongX ? 0 : Math.sign(outZ);
    if (dx * nx + dz * nz > -0.5) continue;
    // Seitlich muss die Kante vor der Figur liegen.
    if (alongX ? z < s.z0 - 0.15 || z > s.z1 + 0.15 : x < s.x0 - 0.15 || x > s.x1 + 0.15) continue;
    const top = s.top(cx, cz);
    const reach = top - y;
    if (reach < REACH_MIN || reach > REACH_MAX) continue;
    if (best && top <= best.top) continue;
    const inward = dist + FIGURE_RADIUS + 0.2;
    const lx = x - nx * inward;
    const lz = z - nz * inward;
    if (ceilingAt(map, x, z, y) < top + 0.3 || blockedAt(map, walls, lx, lz, FIGURE_RADIUS * 0.8, false, top) || ceilingAt(map, lx, lz, top) - top < HEADROOM) continue;
    best = { normal: [nx, 0, nz], top, dist };
  }
  return best;
}

/** Laufwand, an der eine Figur anliegt: nur Bauteile mit `run`, damit nicht jede Hauswand zum Abstoßen taugt. */
export function wallContact(map: MapSpec, x: number, y: number, z: number): WallContact | null {
  for (const p of partsNear(map, x, z, PROBE)) {
    if (!p.run || y >= p.y1 - 0.3 || y + BODY_HEIGHT < p.y0) continue;
    const outX = x - Math.max(p.x0, Math.min(p.x1, x));
    const outZ = z - Math.max(p.z0, Math.min(p.z1, z));
    const alongX = Math.abs(outX) >= Math.abs(outZ);
    const dist = alongX ? Math.abs(outX) : Math.abs(outZ);
    if (dist < 0.05 || dist > FIGURE_RADIUS + 0.2 || (alongX ? Math.abs(outZ) : Math.abs(outX)) > 0.15) continue;
    return { normal: alongX ? [Math.sign(outX), 0, 0] : [0, 0, Math.sign(outZ)], run: true };
  }
  return null;
}

/** Sprungfeder unter den Füßen: Tempo nach oben oder 0. */
export function springUnder(map: MapSpec, x: number, y: number, z: number): number {
  for (const p of partsNear(map, x, z, 0)) if (p.bounce && covers(p, x, z) && Math.abs(y - p.y1) < 0.05) return p.bounce;
  return 0;
}

/** Leiter, an der eine Figur mit Füßen bei `(x, y, z)` steht: `face` ist der Punkt an der Wand, `normal` zeigt von der Wand weg. */
export function ladderContact(map: MapSpec, x: number, y: number, z: number): (LadderContact & { normal: [number, number, number]; face: { x: number; z: number } }) | null {
  for (const l of laddersNear(map, x, z)) {
    if (y < l.y0 - 0.1 || y >= l.y1) continue;
    const out = (x - l.x) * l.nx + (z - l.z) * l.nz;
    const side = Math.abs((x - l.x) * -l.nz + (z - l.z) * l.nx);
    if (out < -0.1 || out > FIGURE_RADIUS + 0.5 || side > 0.5) continue;
    return { normal: [l.nx, 0, l.nz], face: { x: l.x, z: l.z } };
  }
  return null;
}
