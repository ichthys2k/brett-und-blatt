import type { Bau } from './bau';
import { CELL } from './spec';
import type { Sperre } from './stadt';

/*
 * Spielorte der Stadt (P5, #2101): vier Tische auf dem Marktplatz und zwei Portalbögen an der Tübinger Straße. Reine Daten;
 * die Bühne zeigt in der Nähe eine Taste, die Web-App öffnet das Spiel bzw. das Portal (`onOpenGame`, `onOpenPortal`).
 */

export type OrtArt =
  | { art: 'tisch'; spiel: string }
  | { art: 'portal'; ziel: 'rumpelpfad' | 'bibliothek' };

export type Ort = { id: string; name: string; x: number; z: number; drehung: 0 | 90 | 180 | 270 } & OrtArt;

export const ORTE: readonly Ort[] = [
  { id: 'tisch-schach', name: 'Schach', art: 'tisch', spiel: 'chess', x: -5, z: 0, drehung: 90 },
  { id: 'tisch-skat', name: 'Skat', art: 'tisch', spiel: 'skat', x: 5, z: 0, drehung: 270 },
  { id: 'tisch-uno', name: 'Uno', art: 'tisch', spiel: 'uno', x: 0, z: -5, drehung: 180 },
  { id: 'tisch-kreuz', name: 'Drei gewinnt', art: 'tisch', spiel: 'tic-tac-toe', x: 0, z: 5, drehung: 0 },
  { id: 'portal-rumpelpfad', name: 'Rumpelpfad', art: 'portal', ziel: 'rumpelpfad', x: -7, z: 30, drehung: 90 },
  { id: 'portal-bibliothek', name: 'Bibliothek', art: 'portal', ziel: 'bibliothek', x: 7, z: 30, drehung: 270 },
];

/** Reichweite in Metern, in der die Taste „Spielen“ erscheint. */
export const ORT_REICHWEITE = 3;

export function naechsterOrt(x: number, z: number): Ort | null {
  let best: Ort | null = null;
  let d = ORT_REICHWEITE;
  for (const o of ORTE) {
    const e = Math.hypot(o.x - x, o.z - z);
    if (e <= d) {
      best = o;
      d = e;
    }
  }
  return best;
}

export function baueOrte(b: Bau): Sperre[] {
  b.from = 'orte';
  const sperren: Sperre[] = [];
  for (const o of ORTE) {
    if (o.art === 'tisch') {
      b.put('fantasy-town-kit', 'cart', [o.x, 0, o.z], o.drehung, CELL * 0.9, true);
      b.put('fantasy-town-kit', 'lantern', [o.x + 1.2, 0, o.z + 1.2], 0, CELL * 0.8);
    } else {
      // Bogen: zwei Pfeiler mit Fahnen; die Mitte bleibt begehbar (Portal-Taste statt Durchgang).
      for (const s of [-1, 1]) {
        const px = o.x + (o.drehung % 180 === 0 ? s * 1.6 : 0);
        const pz = o.z + (o.drehung % 180 === 0 ? 0 : s * 1.6);
        b.put('castle-kit', 'wall-pillar', [px, 0, pz], 0, [CELL * 0.8, CELL * 2.2, CELL * 0.8], true);
        b.put('castle-kit', 'flag-pennant', [px, CELL * 2.2 * 1.2, pz], 0, CELL);
      }
      b.put('castle-kit', 'wall-doorway', [o.x, 0, o.z], o.drehung, [CELL * 0.8, CELL * 1.0, CELL * 0.8]);
      sperren.push({ x0: o.x - 4, z0: o.z - 4, x1: o.x + 4, z1: o.z + 4 });
    }
  }
  return sperren;
}
