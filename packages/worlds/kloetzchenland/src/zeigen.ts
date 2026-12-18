/*
 * Zeigegeste in Klötzchenland (Vorhaben #1865, L3 #1870): Das Emote „Zeigen“ setzt kurz eine Markierung am Boden in
 * Blickrichtung. Reine Logik ohne three, React und DOM; gezeichnet wird in `ui/WorldStage.tsx`.
 */

/** So weit vor der Person liegt die Markierung (Blöcke). */
export const POINT_DISTANCE = 3;
/** So lange bleibt die Markierung (Millisekunden). */
export const POINT_SHOW_MS = 2500;
/** Höchstens so viele Markierungen gleichzeitig. */
export const POINT_MAX = 8;

export interface PointMark {
  memberId: string;
  x: number;
  y: number;
  z: number;
  at: number;
}

/**
 * Zielpunkt am Boden: `dist` Blöcke vor der Figur (Blickrichtung `(sin yaw, cos yaw)` in x/z). Die Höhe ist die
 * Oberkante des obersten festen Blocks in der Nähe der Figurhöhe (zwei Blöcke hoch, vier tief gesucht), sonst die Füße.
 * `solid(x, y, z)` fragt einen Block ab (ganze Zahlen).
 */
export function pointTarget(
  pos: readonly [number, number, number],
  yaw: number,
  solid: (x: number, y: number, z: number) => boolean,
  dist = POINT_DISTANCE,
): { x: number; y: number; z: number } {
  const x = pos[0] + Math.sin(yaw) * dist;
  const z = pos[2] + Math.cos(yaw) * dist;
  const bx = Math.floor(x);
  const bz = Math.floor(z);
  const top = Math.floor(pos[1]) + 2;
  for (let by = top; by >= top - 6; by -= 1) {
    if (solid(bx, by, bz)) return { x, y: by + 1, z };
  }
  return { x, y: pos[1], z };
}

/** Merkt die laufenden Markierungen; je Person gilt nur die jüngste. Nur Lagen, nie Text. */
export class PointMarks {
  private list: PointMark[] = [];

  add(mark: PointMark): void {
    const finite = [mark.x, mark.y, mark.z].every((n) => Number.isFinite(n));
    if (!finite || mark.memberId.length === 0) return;
    this.list = this.list.filter((m) => m.memberId !== mark.memberId);
    this.list.push(mark);
    if (this.list.length > POINT_MAX) this.list.shift();
  }

  forget(memberId: string): void {
    this.list = this.list.filter((m) => m.memberId !== memberId);
  }

  get size(): number {
    return this.list.length;
  }

  /** Markierungen, die jetzt zu sehen sind; abgelaufene werden verworfen. `age` 0..1. */
  visible(now: number): (PointMark & { age: number })[] {
    this.list = this.list.filter((m) => now - m.at < POINT_SHOW_MS);
    return this.list.map((m) => ({ ...m, age: (now - m.at) / POINT_SHOW_MS }));
  }
}
