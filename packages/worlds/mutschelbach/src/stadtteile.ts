import { STADT_R } from './spec';

/*
 * Stadtteile von Mutschelbach (Lobby-Umbau, #2161): fünf Viertel als Rechtecke in Metern (x nach Osten, z nach Süden,
 * Norden ist −z). Die Marienkirche steht im Nordosten, darum heißt dieses Viertel Kirchviertel; das Gelehrtenviertel
 * mit dem Forschungslabor liegt im Südwesten. Der Markt in der Mitte hat Vorrang vor den vier Vierteln ringsum.
 * Rein, ohne three und DOM.
 */

export type StadtteilId = 'markt' | 'brettgasse' | 'abenteuer' | 'gelehrte' | 'kirche';

export interface Stadtteil {
  id: StadtteilId;
  name: string;
  /** Farbe des Viertels (Fahnen, Anzeige). */
  farbe: string;
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  /** Ein freier Punkt im Viertel, an dem man ankommt (etwa beim Wechsel aus der Karte). */
  ankunft: readonly [number, number];
}

/** Reihenfolge ist Rangfolge: der Markt überdeckt die Ecken der vier Viertel. */
export const STADTTEILE: readonly Stadtteil[] = [
  { id: 'markt', name: 'Markt', farbe: '#d9a441', x0: -12, z0: -12, x1: 12, z1: 12, ankunft: [0, 5.4] },
  { id: 'brettgasse', name: 'Brettgasse', farbe: '#c0504d', x0: -STADT_R, z0: -STADT_R, x1: 0, z1: 0, ankunft: [-17, -27.6] },
  { id: 'abenteuer', name: 'Abenteuerviertel', farbe: '#4f9d5d', x0: 0, z0: 0, x1: STADT_R, z1: STADT_R, ankunft: [33.6, 21] },
  { id: 'gelehrte', name: 'Gelehrtenviertel', farbe: '#4f7fc4', x0: -STADT_R, z0: 0, x1: 0, z1: STADT_R, ankunft: [-33.6, 12] },
  { id: 'kirche', name: 'Kirchviertel', farbe: '#8d6bb5', x0: 0, z0: -STADT_R, x1: STADT_R, z1: 0, ankunft: [33, -5.5] },
];

/** Das Stadtviertel an einem Punkt; außerhalb der Mauer `null`. */
export function stadtteilAt(x: number, z: number): Stadtteil | null {
  if (Math.abs(x) > STADT_R || Math.abs(z) > STADT_R) return null;
  return STADTTEILE.find((s) => x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1) ?? null;
}
