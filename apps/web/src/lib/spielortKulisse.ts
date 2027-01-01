/*
 * Testschalter Spiel-Schauplätze: `?schauplatz=miniatur` in der Einrichtung legt die Miniaturwelt des Orts um den 3D-Tisch.
 * Nur dafür nachgeladen (Welt und three.js).
 */
import { SPIELORTE, STADT_ORTE } from '@brett-und-blatt/world-mutschelbach/spielorte';
import { miniaturTeile, miniaturWelt } from '@brett-und-blatt/world-mutschelbach/spielorte-miniatur';
import { miniaturKulisse } from '@brett-und-blatt/tisch3d';
import { setzeSchauplatz } from '@brett-und-blatt/tisch3d/schauplatzwahl';

/** Blick am Tisch-Baukasten: etwas flacher als sonst, damit hinter den Karten der Ort zu sehen ist. */
const BLICK = { polar: 1.02, radius: 1.25, lookY: 0.05, lookZ: 0.02, minPolar: 0.4, maxPolar: 1.15, minRadius: 0.7, maxRadius: 1.6, maxAzimuth: 0.8 };

export function waehleSpielort(gameId: string): void {
  const ort = [...SPIELORTE, ...STADT_ORTE].find((o) => o.spiele.some((s) => s.id === gameId && s.params.schauplatz));
  if (!ort) return setzeSchauplatz(null);
  const Component = miniaturKulisse({ id: ort.id, name: ort.name, ...ort.miniatur, teile: miniaturTeile(miniaturWelt(ort), ort) });
  setzeSchauplatz({ gameId, Component, camera: BLICK });
}
