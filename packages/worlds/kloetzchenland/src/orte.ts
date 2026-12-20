import { nearestPlace, type DorfPlace } from './dorfTische';

/*
 * Rätsel-Truhe und Brezelstand im Dorf von Klötzchenland (Refs #1770, #1769): zwei feste Orte mit Nähe-Anzeige.
 * Rein, ohne three, React und DOM. Die Bühne meldet die Nähe über den Mechanismus der Dorf-Orte (`DorfPlace`) und zeichnet
 * beide Orte (`ui/WorldOrte.tsx`); das Rätsel und die Kasse selbst liegen in der Web-App (Fenster über der Welt, `onPlaceAction`).
 * Je Spieler lokal: kein Netzverkehr, nichts im Weltstand. Rückschalter: `?orte=0` (oder gespeichert `0` unter `brett-und-blatt:orte`).
 *
 * Bewusst „Rätsel-Truhe“ und nicht Beutekiste: Der Inhalt ist fest (eine Brezel), kein Zufall, keine Ziehung (HUD-Leitplanke 3).
 */

export const TRUHE_ID = 'truhe';
export const STAND_ID = 'brezelstand';
export type OrtId = typeof TRUHE_ID | typeof STAND_ID;

/**
 * Block der Truhe (Westnordecke der Zelle): ebenes Gras am See südöstlich des Startpunkts (8, 8), abseits von Treffpunkt-Platz
 * (Feuer, Bänke, Tafel um x 4 bis 11, z 2 bis 7), Spieltischen (x 13) und Marktstand (x 2 bis 6). Sie blickt zum Startpunkt.
 */
export const TRUHE_BLOCK: readonly [number, number] = [9, 10];
export const TRUHE_YAW = Math.round(Math.atan2(8.5 - (TRUHE_BLOCK[0] + 0.5), 8.5 - (TRUHE_BLOCK[1] + 0.5)) * 1000) / 1000;

/**
 * Der Brezelstand ist ein eigener Bau aus Grundkörpern (kein Voxel-Marktstand: der aus `VOXEL_VILLAGE_PROPS` entfällt auf dem
 * Seed von Klötzchenland, weil dort Wasser liegt). Er steht auf dem Ufer östlich des Brunnens, Vorderseite nach Süden:
 * Mitte (x, z) in Blöcken, Breite und Tiefe; die Kundschaft steht davor.
 */
export const STAND_MITTE: readonly [number, number] = [17.5, 11];
export const STAND_BREITE = 4;
export const STAND_TIEFE = 2;

export const KLOETZCHEN_ORTE: readonly DorfPlace[] = [
  { id: TRUHE_ID, name: 'Rätsel-Truhe', at: TRUHE_BLOCK, radius: 2.0, text: 'Rätsel-Truhe: ein Zahlenschloss.', primaryKey: true },
  { id: STAND_ID, name: 'Mutschelstand', at: [17, 12], radius: 2.4, text: 'Mutschelstand: Kundschaft bedienen.', primaryKey: true },
];

/** Schalter: `?orte=0` blendet beide Orte aus. */
export function orteEnabled(search: string = typeof location !== 'undefined' ? location.search + location.hash : ''): boolean {
  const q = /[?&]orte=([^&#]*)/.exec(search)?.[1];
  if (q === '0' || q === 'aus') return false;
  try {
    return globalThis.localStorage?.getItem('brett-und-blatt:orte') !== '0';
  } catch {
    return true;
  }
}

/** Welcher der beiden Orte ist in Reichweite (`null`, wenn keiner)? */
export function nearestOrt(x: number, y: number, z: number): OrtId | null {
  const p = nearestPlace(KLOETZCHEN_ORTE, x, y, z);
  return p ? (p.id as OrtId) : null;
}

/** Zustand der Truhe: zu (Rätsel offen), offen (Brezel liegt drin) oder leer (Brezel genommen). */
export type TruhenZustand = 'zu' | 'offen' | 'leer';

export function truhenZustand(kette: { solved: boolean }, geholt: boolean): TruhenZustand {
  if (!kette.solved) return 'zu';
  return geholt ? 'leer' : 'offen';
}

/** Deckelwinkel (Bogenmaß, 0 = zu) bewegt sich mit fester Geschwindigkeit auf den Zielwinkel zu (Animation, ohne Überschwingen). */
export const DECKEL_OFFEN = -1.9;
export const DECKEL_TEMPO = 2.6;
export function deckelSchritt(aktuell: number, offen: boolean, dt: number): number {
  const ziel = offen ? DECKEL_OFFEN : 0;
  const d = ziel - aktuell;
  const schritt = DECKEL_TEMPO * Math.max(0, dt);
  return Math.abs(d) <= schritt ? ziel : aktuell + Math.sign(d) * schritt;
}
