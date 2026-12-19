/*
 * Wegpunkt auf der Karte (Dorf, G2 #1967), rein und ohne DOM: Himmelsrichtung eines Weges und der nächste benannte Ort
 * zu einem angetippten Punkt. Norden ist −z (wie auf der Minikarte).
 */

const RICHTUNGEN = ['Norden', 'Nordosten', 'Osten', 'Südosten', 'Süden', 'Südwesten', 'Westen', 'Nordwesten'] as const;

/** Himmelsrichtung eines Weges `(dx, dz)` (x nach Osten, z nach Süden). */
export function himmelsrichtung(dx: number, dz: number): string {
  const grad = (Math.atan2(dx, -dz) * 180) / Math.PI; // 0 = Norden, 90 = Osten
  const i = Math.round((((grad % 360) + 360) % 360) / 45) % 8;
  return RICHTUNGEN[i]!;
}

export interface KartenOrt {
  id: string;
  name: string;
  x: number;
  z: number;
  /** `item` = Spieltisch, `goal` = Ort oder Tor (Zeichen auf der Minikarte). */
  kind: 'item' | 'goal';
}

/** Der nächste Ort innerhalb von `maxDist` Blöcken um den angetippten Punkt, sonst `null`. */
export function naechsterKartenOrt(orte: readonly KartenOrt[], x: number, z: number, maxDist = 7): KartenOrt | null {
  let best: KartenOrt | null = null;
  let bestD = maxDist * maxDist;
  for (const o of orte) {
    const d = (o.x - x) ** 2 + (o.z - z) ** 2;
    if (d <= bestD) {
      bestD = d;
      best = o;
    }
  }
  return best;
}

export interface KartenGrenzen {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** Schritt, in dem der Ausschnitt der Minikarte mitwandert (Blöcke); so zeichnet sich die Karte nicht bei jedem Schritt neu. */
export const KARTEN_RASTER = 4;

/** Quadratischer Ausschnitt mit Halbmesser `radius` um `(x, z)`, auf das Raster gerundet (Klötzchenland, G4 #1969). */
export function kartenAusschnitt(x: number, z: number, radius: number): KartenGrenzen {
  const cx = Math.round(x / KARTEN_RASTER) * KARTEN_RASTER;
  const cz = Math.round(z / KARTEN_RASTER) * KARTEN_RASTER;
  return { minX: cx - radius, maxX: cx + radius, minZ: cz - radius, maxZ: cz + radius };
}

/** Nur Punkte innerhalb der Grenzen (sonst klebten sie am Kartenrand und zeigten eine falsche Lage). */
export function imAusschnitt<T extends { x: number; z: number }>(points: readonly T[], bounds: KartenGrenzen): T[] {
  return points.filter((p) => p.x >= bounds.minX && p.x <= bounds.maxX && p.z >= bounds.minZ && p.z <= bounds.maxZ);
}
