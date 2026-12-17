import { beatClipRate, figureClipFor } from '@brett-und-blatt/engine';

/** Reine Rechnung (ohne Musik-Modul, damit testbar): Geschwindigkeit für `takt` Schläge je Durchlauf bei `bpm`; ohne eines von beiden 1. */
export function danceRate(durationMs: number, bpm: number | undefined, takt: number | undefined): number {
  if (bpm === undefined || takt === undefined) return 1;
  return beatClipRate(durationMs, bpm, takt);
}

/** Länge eines Durchlaufs des Katalog-Clips in ms (0, wenn es ihn nicht gibt). */
export const figureClipMs = (clipId: string): number => figureClipFor(clipId)?.ms ?? 0;
