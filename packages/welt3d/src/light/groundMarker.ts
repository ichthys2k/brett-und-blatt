/*
 * Rechnung für den Bodenkreis (Tiefenhilfe, #1759 M0): Größe und Deckkraft des Schattenkreises
 * unter der Figur in Abhängigkeit von der Höhe über dem Boden. Frei von three.js und React.
 */

export interface GroundMarkerLook {
  /** Radius des Kreises in Metern. */
  radius: number;
  /** Deckkraft 0..1. */
  opacity: number;
  /** Länge der Lotlinie in Metern (0 = ausgeblendet). */
  plumbLength: number;
}

export const GROUND_MARKER_BASE_RADIUS = 0.42;
export const GROUND_MARKER_MIN_RADIUS = 0.2;
export const GROUND_MARKER_MAX_HEIGHT = 4;
/** Ab dieser Höhe über dem Boden erscheint die Lotlinie. */
export const GROUND_MARKER_PLUMB_FROM = 0.3;

/** Je höher die Figur, desto kleiner und blasser der Kreis; ohne Boden (NaN) wird er ausgeblendet. */
export function groundMarkerLook(heightAboveGround: number, baseRadius = GROUND_MARKER_BASE_RADIUS): GroundMarkerLook {
  if (!Number.isFinite(heightAboveGround)) return { radius: 0, opacity: 0, plumbLength: 0 };
  const h = Math.max(0, heightAboveGround);
  const t = Math.min(1, h / GROUND_MARKER_MAX_HEIGHT);
  const radius = baseRadius + (Math.min(baseRadius, GROUND_MARKER_MIN_RADIUS) - baseRadius) * t;
  const opacity = 0.55 * (1 - 0.7 * t);
  return { radius, opacity, plumbLength: h >= GROUND_MARKER_PLUMB_FROM ? h : 0 };
}
