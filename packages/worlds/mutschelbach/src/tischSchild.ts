/*
 * Namensschilder im Blick auf den Tisch (Zuschauen am Tisch, #2161), ohne three, React und DOM: Beim Heranholen und im
 * Hochformat liegen die Sitzenden außerhalb des Bildes. Ihre Schilder rücken dann an den Rand und bleiben ganz sichtbar.
 * Alle Werte in Bildkoordinaten von -1 bis 1 (x nach rechts, y nach oben).
 */

/** Unten liegt die Tischtafel, oben stehen Menü und Karte: dort darf kein Schild hin. */
export const SCHILD_UNTEN = -0.5;
export const SCHILD_OBEN = 0.6;
/** Am linken und rechten Rand stehen weiter oben Karte und Knöpfe: ein seitlich herangeholtes Schild bleibt darunter. */
export const SCHILD_OBEN_AM_RAND = -0.15;
const RAND = 0.03;
/** Breitestes Schild in Pixeln und als Anteil der Bildbreite: ganz nah bedeckte es sonst das Brett. */
const BREITE_MAX_PX = 170;
const BREITE_MAX_ANTEIL = 0.3;

export interface SchildLage {
  x: number;
  y: number;
  /** Faktor, um den das Schild verkleinert wird (höchstens 1). */
  groesse: number;
}

export function schildImBild(x: number, y: number, halbBreite: number, halbHoehe: number, bildBreitePx: number): SchildLage {
  const maxHalb = Math.min(BREITE_MAX_ANTEIL, BREITE_MAX_PX / Math.max(1, bildBreitePx));
  const groesse = halbBreite > maxHalb ? maxHalb / halbBreite : 1;
  const grenzeX = 1 - RAND - halbBreite * groesse;
  const h = halbHoehe * groesse;
  const oben = Math.abs(x) > grenzeX ? SCHILD_OBEN_AM_RAND : SCHILD_OBEN;
  return {
    x: Math.max(-grenzeX, Math.min(grenzeX, x)),
    y: Math.max(SCHILD_UNTEN + h, Math.min(oben - h, y)),
    groesse,
  };
}
