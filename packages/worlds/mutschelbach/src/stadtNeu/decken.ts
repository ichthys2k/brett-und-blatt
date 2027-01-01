/*
 * Was in der neuen Stadt (`stadt=neu`) über dem Kopf hängt: Stürze und Dächer der Torhäuser. Zu Fuß geht man darunter
 * durch, die Kamera aber muss davor bleiben, sonst sähe man beim Hereinkommen nur das Innere des Torhauses. Rein.
 */
import type { Kollision } from '../kollision';
import type { Welt } from '../welt';

export interface Decke {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  /** Höhenbereich in Metern. */
  von: number;
  bis: number;
}

export function mitDecken(welt: Welt, decken: readonly Decke[]): Welt {
  const alt = welt.kollision;
  const kollision = Object.create(alt) as Kollision;
  kollision.blockedAt = (x, z, r, y) =>
    alt.blockedAt(x, z, r, y) || decken.some((d) => x > d.x0 - r && x < d.x1 + r && z > d.z0 - r && z < d.z1 + r && y > d.von - r && y < d.bis + r);
  return { ...welt, kollision };
}
