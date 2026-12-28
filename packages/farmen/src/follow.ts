/** Wer gefüttert wurde, läuft die Spur der Figur nach; so findet er auch durch das Tor. */
export interface Point {
  x: number;
  z: number;
}

const STEP_M = 0.25;
const MAX_POINTS = 120;

/** Merkt sich den Weg in kurzen Stücken, das neueste zuletzt. */
export function trace(trail: Point[], { x, z }: Point): void {
  const last = trail[trail.length - 1];
  if (last && Math.hypot(x - last.x, z - last.z) < STEP_M) return;
  trail.push({ x, z });
  if (trail.length > MAX_POINTS) trail.shift();
}

/** Der Punkt `behind` Meter vor dem Ende der Spur. */
export function alongTrail(trail: readonly Point[], behind: number): Point | null {
  let left = behind;
  for (let i = trail.length - 1; i > 0; i--) {
    const a = trail[i]!;
    const b = trail[i - 1]!;
    const length = Math.hypot(a.x - b.x, a.z - b.z);
    if (length >= left) return { x: a.x + ((b.x - a.x) * left) / length, z: a.z + ((b.z - a.z) * left) / length };
    left -= length;
  }
  return trail[0] ?? null;
}

/** Ein Schritt auf `to` zu, höchstens `max` Meter. */
export function towards(from: Point, to: Point, max: number): Point {
  const d = Math.hypot(to.x - from.x, to.z - from.z);
  return d <= max ? { x: to.x, z: to.z } : { x: from.x + ((to.x - from.x) * max) / d, z: from.z + ((to.z - from.z) * max) / d };
}
