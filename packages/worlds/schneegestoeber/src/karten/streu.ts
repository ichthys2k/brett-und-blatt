import { Rng } from '@brett-und-blatt/engine';

import type { Box } from '../map';

/**
 * Einzelne Deckungen in der Landschaft (verschneite Holzstapel), aus einem festen Startwert: `tries` Versuche auf `w` × `d` Metern um
 * die Kartenmitte; Wege bleiben frei.
 */
export function strewnBoxes(seed: string, tries: number, w: number, d: number, paths: readonly (readonly number[])[]): Box[] {
  const rng = Rng.fromSeed(seed);
  const out: Box[] = [];
  const offPath = (x: number, z: number): boolean =>
    !paths.some((p) => {
      for (let i = 0; i + 3 < p.length; i += 2) {
        const [ax, az, bx, bz] = [p[i]!, p[i + 1]!, p[i + 2]!, p[i + 3]!];
        const l2 = (bx - ax) ** 2 + (bz - az) ** 2;
        const k = l2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l2)) : 0;
        if (Math.hypot(x - ax - (bx - ax) * k, z - az - (bz - az) * k) < 9) return true;
      }
      return false;
    });
  for (let i = 0; i < tries; i += 1) {
    const b = { x: rng.int(w) - w / 2, z: rng.int(d) - d / 2, w: 2 + rng.int(3), d: 2 + rng.int(3), h: 2 };
    if (offPath(b.x, b.z)) out.push(b);
  }
  return out;
}
