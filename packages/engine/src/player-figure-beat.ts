/*
 * Tänze im Takt (#1585, Stufe B): reine Rechnung ohne Uhr und ohne Browser. Ein Zeichner fragt `beatClipRate`, wie
 * schnell ein Clip laufen muss, damit ein Durchlauf genau `takt` Schläge dauert, und `beatPhase`/`nextBeatMs`, wo
 * im Schlag die Musik gerade ist. Die Musikanbindung selbst folgt in der Web-App.
 */

const MIN_RATE = 0.5;
const MAX_RATE = 2;

const valid = (n: number): boolean => Number.isFinite(n) && n > 0;

/** Länge eines Schlags in ms; 0, wenn `bpm` unbrauchbar ist. */
export function beatMs(bpm: number): number {
  return valid(bpm) ? 60000 / bpm : 0;
}

/**
 * Abspielgeschwindigkeit, damit ein Durchlauf des Clips (`clipMs`) genau `takt` Schläge dauert, geklemmt auf
 * 0,5 bis 2. Bei unbrauchbaren Werten (NaN, 0, negativ) läuft der Clip normal (1).
 */
export function beatClipRate(clipMs: number, bpm: number, takt: number): number {
  if (!valid(clipMs) || !valid(bpm) || !valid(takt)) return 1;
  const rate = clipMs / (takt * beatMs(bpm));
  return Math.min(MAX_RATE, Math.max(MIN_RATE, rate));
}

/** Phase 0 bis unter 1 innerhalb des aktuellen Schlags; vor dem Start und bei unbrauchbaren Werten 0. */
export function beatPhase(nowMs: number, startMs: number, bpm: number): number {
  const beat = beatMs(bpm);
  if (!beat || !Number.isFinite(nowMs) || !Number.isFinite(startMs)) return 0;
  const elapsed = nowMs - startMs;
  if (elapsed <= 0) return 0;
  return (elapsed % beat) / beat;
}

/** Zeitpunkt des nächsten Schlags nach `nowMs` (der Start selbst zählt als Schlag); bei Unbrauchbarem `nowMs`. */
export function nextBeatMs(nowMs: number, startMs: number, bpm: number): number {
  const beat = beatMs(bpm);
  if (!beat || !Number.isFinite(nowMs) || !Number.isFinite(startMs)) return nowMs;
  if (nowMs <= startMs) return startMs;
  return startMs + Math.ceil((nowMs - startMs) / beat) * beat;
}
