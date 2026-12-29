/*
 * Messbetrieb für den Benchmark (`#/benchmark`): Die Seite lädt Teile der App mit `?bench=1` (oder `bench=weit`) in einem
 * Rahmen. Dann gilt die Startstufe des Geräts ohne Automatik und ohne Grenze der Bildrate, damit Läufe vergleichbar sind,
 * und die 3D-Ansicht meldet ihre Zeichenwerte. Gespeichert wird nichts.
 */

export type BenchArt = '1' | 'weit';

export const benchAusAdresse = (hash: string): BenchArt | null => (/[?&]bench=(1|weit)\b/.exec(hash)?.[1] as BenchArt | undefined) ?? null;

export const BENCH: BenchArt | null = typeof window === 'undefined' ? null : benchAusAdresse(window.location.hash);

/** So schnell dreht sich die Kamera in den Welten (rad/s): eine Runde in 20 Sekunden. */
export const BENCH_DREHEN = BENCH ? Math.PI / 10 : 0;

/** Was die 3D-Ansicht dem Benchmark meldet (`window.__bubBench`). */
export interface BenchProbe {
  frames: number;
  calls: number;
  triangles: number;
  stufe: number;
  dpr: number;
}
