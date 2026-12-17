/*
 * Blick der Spielfigur (#1585): Richtung als -1…1 (x rechts, y unten) wird zu einer kleinen Verschiebung der Augen in
 * SVG-Einheiten. Klein gehalten, damit nichts aus dem Gesicht rutscht.
 */

/** Größte Verschiebung je Richtung (SVG-Einheiten): Kind und Tier. */
export const GAZE_MAX = { person: 3, pet: 1.5 } as const;

const unit = (value: number): number => (Number.isFinite(value) ? Math.max(-1, Math.min(1, value)) : 0);

/** Verschiebung der Augen für eine Blickrichtung; ungültige Werte und fehlende Richtung ergeben (0, 0). */
export function gazeOffset(dir: { x: number; y: number } | undefined, maxUnits: number): { x: number; y: number } {
  const max = Number.isFinite(maxUnits) ? Math.max(0, maxUnits) : 0;
  if (!dir) return { x: 0, y: 0 };
  // `+ 0` macht aus -0 eine 0.
  return { x: unit(dir.x) * max + 0, y: unit(dir.y) * max + 0 };
}
