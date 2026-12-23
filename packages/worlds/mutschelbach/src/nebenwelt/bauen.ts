/* Gemeinsame Helfer der Nebenwelten (#2258): Gitterwände um die begehbare Fläche, Teile und Blöcke. Rein. */
import type { KenneyRotY } from '@brett-und-blatt/kenney3d/light';
import type { BiomTeil, OrtTeil } from '../biome';
import { hash2 } from '../rng';
import type { Blocker } from '../spec';

/** Kantenlänge einer Wandzelle in Metern. */
export const ZELLE = 3;

/** Eine begehbare Fläche: Kreis oder Gang zwischen zwei Punkten. */
export type Flaeche = { x: number; z: number; r: number } | { von: readonly [number, number]; nach: readonly [number, number]; r: number };

export function abstandZu(f: Flaeche, x: number, z: number): number {
  if ('x' in f) return Math.hypot(x - f.x, z - f.z) - f.r;
  const [ax, az] = f.von;
  const [dx, dz] = [f.nach[0] - ax, f.nach[1] - az];
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - ax - t * dx, z - az - t * dz) - f.r;
}

export const begehbar = (flaechen: readonly Flaeche[], x: number, z: number): boolean => flaechen.some((f) => abstandZu(f, x, z) <= 0);

/** Mitten aller Zellen, die selbst nicht begehbar sind, aber an eine begehbare grenzen (Koordinaten relativ zur Szene). */
export function wandzellen(flaechen: readonly Flaeche[], halb: number): [number, number][] {
  const out: [number, number][] = [];
  const n = Math.ceil(halb / ZELLE);
  for (let i = -n; i <= n; i += 1) {
    for (let j = -n; j <= n; j += 1) {
      const [x, z] = [i * ZELLE, j * ZELLE];
      if (begehbar(flaechen, x, z)) continue;
      let rand = false;
      for (let a = -1; a <= 1 && !rand; a += 1) for (let b = -1; b <= 1 && !rand; b += 1) rand = begehbar(flaechen, x + a * ZELLE, z + b * ZELLE);
      if (rand) out.push([x, z]);
    }
  }
  return out;
}

/** Feste Zufallszahl 0..1 je Ding und Zweck. */
export const wurf = (seed: number, i: number, k = 0): number => hash2(seed + k, i, i * 7 + 3);

export const drehung = (seed: number, i: number): KenneyRotY => (Math.floor(wurf(seed, i, 91) * 4) * 90) as KenneyRotY;

/** Sammelt Teile und Blöcke einer Szene, Koordinaten relativ zu ihrer Mitte. */
export function sammler(id: string, [mx, mz]: readonly [number, number]) {
  const teile: BiomTeil[] = [];
  const blocker: Blocker[] = [];
  const block = (x: number, z: number, hx: number, hoch: number, hz = hx) => {
    blocker.push({ x0: mx + x - hx, z0: mz + z - hz, x1: mx + x + hx, z1: mz + z + hz, from: 'nebenwelt', y0: -0.3, y1: hoch });
  };
  const teil = (t: OrtTeil) => {
    teile.push({ id: `${id}-${teile.length}`, kit: t.kit ?? 'nature-kit', model: t.model, pos: [mx + t.x, t.dy ?? 0, mz + t.z], rotY: t.rotY ?? 0, scale: t.scale ?? 1, ...(t.farbe ? { farbe: t.farbe } : {}), from: 'biom' });
    if (t.kern) block(t.x, t.z, t.kern[0], t.kern[1], t.kern[2]);
  };
  return { teile, blocker, teil, block };
}
