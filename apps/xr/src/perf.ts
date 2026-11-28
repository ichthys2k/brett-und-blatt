/**
 * Leistungsmessung (VR-Taverne T0, #907): Richtwerte für die Quest 3 im Browser und reine
 * Rechnung über die gemessenen Bilder. `scene/PerfStats.tsx` füttert sie mit Zeitstempeln und den
 * Zählern des Renderers (`gl.info.render`), Tests prüfen sie ohne Brille.
 */

/**
 * Richtwerte je Bild und **je Auge** (in VR zählt three beide Augen zusammen; `PerfStats` teilt
 * durch die Zahl der Ansichten). 72 Bilder/s ist die Bildrate der Quest im Browser; Dreiecke und
 * Zeichenaufrufe sind die üblichen Grenzen für Mobil-VR, Punktlichter kosten in three je Material
 * und Licht Rechenzeit in jedem Bildpunkt.
 */
export const PERF_BUDGET = { fps: 72, frameMs: 1000 / 72, triangles: 150_000, calls: 100, lights: 4 } as const;

export interface PerfSample {
  /** Bilder je Sekunde über das Messfenster. */
  fps: number;
  /** Längstes Bild im Messfenster (ms). */
  worstMs: number;
  /** Dreiecke und Zeichenaufrufe je Auge (bzw. je Bild ohne Brille). */
  triangles: number;
  calls: number;
  /** Ansichten je Bild: 2 in der Brille, 1 im Browser. */
  views?: number;
  /** Sichtbare Punkt-, Spot- und Richtungslichter. */
  lights: number;
}

/** Zählt Bilder über ein gleitendes Fenster (Standard 1 s) und merkt sich das längste Bild. */
export class FrameMeter {
  private stamps: number[] = [];
  constructor(private windowMs = 1000) {}

  tick(now: number): void {
    this.stamps.push(now);
    const cut = now - this.windowMs;
    while (this.stamps.length > 2 && this.stamps[0]! < cut) this.stamps.shift();
  }

  get fps(): number {
    if (this.stamps.length < 2) return 0;
    const span = this.stamps[this.stamps.length - 1]! - this.stamps[0]!;
    return span > 0 ? ((this.stamps.length - 1) * 1000) / span : 0;
  }

  get worstMs(): number {
    let worst = 0;
    for (let i = 1; i < this.stamps.length; i += 1) worst = Math.max(worst, this.stamps[i]! - this.stamps[i - 1]!);
    return worst;
  }
}

/** Was über den Richtwerten liegt, als kurze deutsche Hinweise (leer = alles im Rahmen). */
export function budgetWarnings(sample: PerfSample, budget = PERF_BUDGET): string[] {
  const out: string[] = [];
  // 5 % Spielraum, weil die Messung über ein Fenster mittelt und die Bildrate leicht schwankt.
  if (sample.fps > 0 && sample.fps < budget.fps * 0.95) out.push(`Bildrate ${Math.round(sample.fps)} unter ${budget.fps}`);
  if (sample.triangles > budget.triangles) out.push(`${sample.triangles} Dreiecke über ${budget.triangles}`);
  if (sample.calls > budget.calls) out.push(`${sample.calls} Zeichenaufrufe über ${budget.calls}`);
  if (sample.lights > budget.lights) out.push(`${sample.lights} Lichter über ${budget.lights}`);
  return out;
}

/** Zeilen für das Schild in der Szene. */
export function perfLines(sample: PerfSample): string[] {
  const warnings = budgetWarnings(sample);
  return [
    `📊 ${Math.round(sample.fps)} Bilder/s · längstes ${sample.worstMs.toFixed(1)} ms`,
    `${(sample.triangles / 1000).toFixed(1)} k Dreiecke · ${sample.calls} Aufrufe${(sample.views ?? 1) > 1 ? ' je Auge' : ''} · ${sample.lights} Lichter`,
    warnings.length ? `⚠ ${warnings.join(', ')}` : '✓ im Rahmen',
  ];
}

/** Zähler des Renderers (alle Ansichten eines Bilds zusammen) auf eine Ansicht umrechnen. */
export function perView(total: { triangles: number; calls: number }, views: number): { triangles: number; calls: number } {
  const n = Math.max(1, views);
  return { triangles: Math.round(total.triangles / n), calls: Math.round(total.calls / n) };
}
