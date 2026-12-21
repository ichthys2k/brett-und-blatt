/*
 * Schnellring (Strategie-UI S3 #2129): Auswahl nach Richtung beim Halten und Loslassen (Maus: Rechtsklick halten,
 * Finger: langes Drücken, Controller: Schultertaste halten und Stick). Leitplanke 6 bleibt: Wer nichts wählt (Loslassen
 * nahe der Mitte), lässt den Ring offen stehen und tippt dann an. Rein, ohne DOM.
 */
export const QUICK_RING_MIN = 3;
export const QUICK_RING_MAX = 8;
/** Halten, bevor der Ring aufgeht (ms). */
export const QUICK_RING_HOLD_MS = 250;
/** Innerhalb dieses Abstands (px) vom Mittelpunkt gilt nichts als gewählt. */
export const QUICK_RING_DEAD_PX = 26;
/** Bewegt sich der Zeiger vor dem Aufgehen weiter als so viel (px), war es ein Ziehen und kein Halten. */
export const QUICK_RING_SLOP_PX = 6;

/** Eintrag unter dem Zeiger: Der erste liegt oben, dann im Uhrzeigersinn (wie `radialLayout`); `-1` in der Mitte. */
export function ringIndexAt(dx: number, dy: number, count: number, dead = QUICK_RING_DEAD_PX): number {
  const n = Math.max(1, Math.min(QUICK_RING_MAX, Math.round(count)));
  if (Math.hypot(dx, dy) <= dead) return -1;
  let a = Math.atan2(dy, dx) + Math.PI / 2;
  if (a < 0) a += 2 * Math.PI;
  return Math.round(a / ((2 * Math.PI) / n)) % n;
}

export type RingRelease = { kind: 'pick'; index: number } | { kind: 'stay' };

/** Loslassen: gewählter Eintrag oder offen lassen; gesperrte Einträge zählen als nicht gewählt. */
export function ringRelease(index: number, disabled: readonly boolean[] = []): RingRelease {
  return index >= 0 && !disabled[index] ? { kind: 'pick', index } : { kind: 'stay' };
}

/** Mittelpunkte der Einträge um die Mitte (px), gleiche Reihenfolge wie `ringIndexAt`. */
export function ringPoints(count: number, radius = 74): { x: number; y: number }[] {
  const n = Math.max(1, Math.min(QUICK_RING_MAX, Math.round(count)));
  return Array.from({ length: n }, (_, i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    return { x: Math.round(Math.cos(a) * radius), y: Math.round(Math.sin(a) * radius) };
  });
}

/** Zieht den Ring in den Bildschirm (Mittelpunkt in px), damit kein Eintrag abgeschnitten wird. */
export function ringClamp(center: { x: number; y: number }, size: { w: number; h: number }, radius = 74, item = 52): { x: number; y: number } {
  const m = radius + item / 2 + 4;
  return { x: Math.max(m, Math.min(size.w - m, center.x)), y: Math.max(m, Math.min(size.h - m, center.y)) };
}
