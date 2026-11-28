/*
 * Wettschlingen im Takt (#957, Barrierefreiheit): Statt möglichst schnell zu klicken, tippt man im Takt eines gleichmäßigen
 * Schlags. Gewertet wird die Genauigkeit, nicht das Tempo: Jeder Schlag, den ein Tipp trifft, zählt einmal. Dieselben drei
 * Medaillen wie beim schnellen Klicken, nur mit eigenen Schwellen. Rein: Die Seite liefert die Zeitpunkte der Tipps.
 */

/** Schläge je Minute. */
export const RHYTHM_BPM = 100;
/** Ein Tipp trifft einen Schlag, wenn er höchstens so viele Millisekunden daneben liegt. */
export const RHYTHM_WINDOW_MS = 160;
/** Abstand der Schläge (ms). */
export const RHYTHM_BEAT_MS = 60_000 / RHYTHM_BPM;
/** Medaillen im Takt: Treffer von höchstens `RHYTHM_BEATS` Schlägen in 30 Sekunden (Bronze, Silber, Gold). */
export const RHYTHM_MEDALS = [20, 32, 42] as const;

/** Wie viele Schläge es in `seconds` Sekunden gibt (der erste liegt bei null). */
export const rhythmBeats = (seconds: number): number => Math.floor((seconds * 1000) / RHYTHM_BEAT_MS);

/**
 * Wie viele verschiedene Schläge die Tipps (Millisekunden seit dem Start) treffen. Jeder Tipp zählt für den nächsten Schlag,
 * ein Schlag zählt höchstens einmal; wer wild klickt, trifft nicht mehr als ein Takt hergibt.
 */
export function rhythmScore(taps: readonly number[], seconds: number): number {
  const beats = rhythmBeats(seconds);
  const hit = new Set<number>();
  for (const t of taps) {
    if (!Number.isFinite(t) || t < -RHYTHM_WINDOW_MS) continue;
    const beat = Math.round(t / RHYTHM_BEAT_MS);
    if (beat < 0 || beat >= beats) continue;
    if (Math.abs(t - beat * RHYTHM_BEAT_MS) <= RHYTHM_WINDOW_MS) hit.add(beat);
  }
  return hit.size;
}
