/*
 * Spiel-Schauplätze (#2577): legt die Miniaturwelt des Orts, an dem ein Spiel in Mutschelbach steht, um den 3D-Tisch.
 * Wird nur nachgeladen, wenn eine Partie in 3D erscheinen kann (bringt Ortsdaten und three.js mit).
 */
import { baseGameId } from '@brett-und-blatt/engine';
import { miniaturKulisse } from '@brett-und-blatt/tisch3d';
import { setzeSchauplatz } from '@brett-und-blatt/tisch3d/schauplatzwahl';
import { grafikStand } from '@brett-und-blatt/welt3d/grafik';
import ORTE from 'virtual:spielorte-miniatur';

/** Blick am Tisch-Baukasten: etwas flacher als sonst, damit hinter den Karten der Ort zu sehen ist. */
const BLICK = { polar: 1.02, radius: 1.25, lookY: 0.05, lookZ: 0.02, minPolar: 0.4, maxPolar: 1.15, minRadius: 0.7, maxRadius: 1.6, maxAzimuth: 0.8 };

export function waehleSpielort(gameId: string): void {
  // Die Fassung „Mit Fragen“ sitzt am Ort des Grundspiels.
  const ort = ORTE[baseGameId(gameId)];
  if (!ort) return setzeSchauplatz(null);
  // Auf schwachen Geräten (Kindle, alte Handys) ohne Streubäume und Gras: nur der Ort selbst.
  const vorgabe = grafikStand().stufe < 2 ? { ...ort, streu: [], gras: 0 } : ort;
  setzeSchauplatz({ gameId, Component: miniaturKulisse(vorgabe), camera: BLICK });
}
