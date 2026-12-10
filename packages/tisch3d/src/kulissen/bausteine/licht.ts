/**
 * Licht-Bausteine für Kulissen (#1498, aus der Marktplatz-Arena #1482 herausgelöst): reine Rechnung,
 * testbar ohne three.js.
 */

/** Skaliert Intensität und Reichweite eines PointLights (decay = 2) physikalisch konsistent für `worldScale`. */
export function scalePointLight(baseIntensity: number, baseDistance: number, worldScale = 1): { intensity: number; distance: number } {
  const s = Math.max(0.1, worldScale);
  return { intensity: baseIntensity * s * s, distance: baseDistance * s };
}

/** Berechnet flackernde Laternen-Intensität (rein deterministisch, testbar). */
export function flickerIntensity(base: number, timeSec: number, phase = 0): number {
  return base + Math.sin(timeSec * 4.3 + phase) * 0.08 + Math.sin(timeSec * 11.7 + phase * 1.9) * 0.04;
}

/** Wünscht das Gerät weniger Bewegung (`prefers-reduced-motion: reduce`)? */
export const reducedMotion = (): boolean =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
