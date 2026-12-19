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
