import { FIGURE_CATALOG } from '@brett-und-blatt/engine';
import { danceRate } from './danceRateCalc';
import { useCurrentTrack } from './music';

/*
 * Tänze im Takt der Musik (#1585, Stufe B): aus dem Tempo des laufenden Stücks (`bpm`) und dem Takt des Tanzes
 * (Schläge je Durchlauf) ergibt sich die Abspielgeschwindigkeit der Figur. Ohne Tempo oder Takt bleibt es bei 1.
 */

/** Geschwindigkeit des Clips `clipId` zum laufenden Stück; `durationMs` ist die Länge eines Durchlaufs. */
export function useDanceRate(clipId: string, durationMs: number): number {
  const track = useCurrentTrack();
  const takt = FIGURE_CATALOG.find((entry) => entry.id === clipId)?.takt;
  return danceRate(durationMs, track?.bpm, takt);
}
