import { pixelsPerMeter, projectPoint, type Viewport } from './camera';
import type { CameraView } from './types';

export interface PickTarget {
  id: number;
  x: number;
  z: number;
  radius: number;
  height: number;
}

/** Abstand eines Punkts zu einer Strecke. */
export function segmentDistance(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 > 1e-9 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2)) : 0;
  return Math.hypot(px - ax - dx * t, py - ay - dy * t);
}

/**
 * Sucht die Figur, deren aufrechte Kapsel im Bild dem Zeiger am nächsten liegt. Wer wirklich getroffen ist, geht vor;
 * unter mehreren Getroffenen gewinnt die Kapsel, deren Achse näher liegt (große Gebäude verdecken so keine Figuren).
 */
export function pickActor(c: CameraView, v: Viewport, px: number, py: number, targets: Iterable<PickTarget>, slackPx = 0): number | null {
  let best: number | null = null;
  let bestScore = Infinity;
  for (const t of targets) {
    const foot = projectPoint(c, v, t.x, Math.min(t.radius, t.height / 2), t.z);
    const head = projectPoint(c, v, t.x, Math.max(t.height - t.radius, t.height / 2), t.z);
    if (!foot || !head) continue;
    const r = Math.max(4, t.radius * pixelsPerMeter(v, foot.depth));
    const d = segmentDistance(px, py, foot.x, foot.y, head.x, head.y);
    if (d > r + slackPx) continue;
    const score = d <= r ? d / r : 1 + (d - r) / Math.max(1, slackPx);
    if (score < bestScore) {
      bestScore = score;
      best = t.id;
    }
  }
  return best;
}
