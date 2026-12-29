/*
 * Messbetrieb für den Benchmark (`#/benchmark`): Die Seite lädt Teile der App mit `?bench=1` (oder `bench=weit`, `bench=flug`) in einem
 * Rahmen. Dann gilt die Startstufe des Geräts ohne Automatik und ohne Grenze der Bildrate, damit Läufe vergleichbar sind,
 * und die 3D-Ansicht meldet ihre Zeichenwerte. Gespeichert wird nichts.
 */

export type BenchArt = '1' | 'weit' | 'flug';

export const benchAusAdresse = (hash: string): BenchArt | null => (/[?&]bench=(1|weit|flug)\b/.exec(hash)?.[1] as BenchArt | undefined) ?? null;

export const BENCH: BenchArt | null = typeof window === 'undefined' ? null : benchAusAdresse(window.location.hash);

/**
 * Vergleichsmessung für langsame Geräte (`&ohne=…`): `klein` zeichnet viel weniger Bildpunkte (kostet die Füllrate?),
 * `flach` ohne Licht und eigene Stoffe (kosten die Shader?), `leer` gar keine Szene (was bleibt ohne 3D-Inhalt?).
 */
export type BenchOhne = 'klein' | 'flach' | 'leer';

export const ohneAusAdresse = (hash: string): BenchOhne | null => (benchAusAdresse(hash) ? ((/[?&]ohne=(klein|flach|leer)\b/.exec(hash)?.[1] as BenchOhne | undefined) ?? null) : null);

export const BENCH_OHNE: BenchOhne | null = typeof window === 'undefined' ? null : ohneAusAdresse(window.location.hash);
/** Pixeldichte bei `ohne=klein`. */
export const BENCH_KLEIN_DPR = 0.4;

/** So schnell dreht sich die Kamera in den Welten (rad/s): eine Runde in 20 Sekunden. */
export const BENCH_DREHEN = BENCH && BENCH !== 'flug' ? Math.PI / 10 : 0;

/** Was die 3D-Ansicht dem Benchmark meldet (`window.__bubBench`). */
export interface BenchProbe {
  frames: number;
  calls: number;
  triangles: number;
  stufe: number;
  dpr: number;
}
