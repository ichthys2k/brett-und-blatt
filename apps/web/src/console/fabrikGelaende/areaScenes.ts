/*
 * Welche Bauplätze gerade gezeichnet werden (#2577, „Fabrik überall“): nur die in Sichtweite. Der nächste kommt zuerst, höchstens
 * einer je Aufruf, damit das Bild beim Näherkommen nicht stockt; wer weit weggeht, gibt den Speicher wieder frei.
 */
import type { Area } from '@brett-und-blatt/fabrik-gelaende/hill';
import type { Works } from '@brett-und-blatt/fabrik-gelaende/works';
import { Group } from 'three';
import type { AreaScene } from './scene';

/** Bis zu diesem Abstand (Meter vom Rand) ist ein Platz zu sehen; dahinter rechnet er nur noch. */
export const SIGHT = 250;
/** So viele Plätze höchstens zugleich, die nächsten zuerst: Mehr trägt ein Tablet nicht (Messung E2). */
export const MOST_DRAWN = 12;
/** Etwas mehr zum Loslassen, sonst entstünde er an der Grenze immer wieder neu. */
const LEAVE = SIGHT + 60;

/** Abstand vom Rand der Baufläche, 0 darauf. */
export const distanceTo = ({ corner, side }: Pick<Area, 'corner' | 'side'>, x: number, z: number): number =>
  Math.hypot(Math.max(corner.x - x, 0, x - corner.x - side), Math.max(corner.z - z, 0, z - corner.z - side));

/** Der nächste Platz und wie weit er weg ist. */
export function nearestArea(works: Works, x: number, z: number): { area: number; away: number } {
  let best = { area: 0, away: Infinity };
  works.hills.forEach(({ area }, i) => {
    const away = distanceTo(area, x, z);
    if (away < best.away) best = { area: i, away };
  });
  return best;
}

/** Geht eine Linie in Sichtweite vorbei? Weite Linien sieht man auch zwischen den Plätzen. */
export function lineInSight(works: Works, x: number, z: number): boolean {
  return works.lines().some((l) => {
    if (!l.from || !l.to) return false;
    const [a, b] = [works.centre(l.draft.from), works.centre(l.draft.to)];
    const [dx, dz] = [b.x - a.x, b.z - a.z];
    const t = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)));
    return Math.hypot(a.x + dx * t - x, a.z + dz * t - z) < SIGHT;
  });
}

export class AreaScenes {
  readonly root = new Group();
  /** Gezeichnete Plätze nach ihrer Nummer. */
  readonly drawn = new Map<number, Pick<AreaScene, 'root' | 'near' | 'dispose' | 'setBuild' | 'show'>>();

  constructor(private readonly works: Works, private readonly make: (area: number) => Pick<AreaScene, 'root' | 'near' | 'dispose' | 'setBuild' | 'show'>) {}

  /** Räumt auf und baut höchstens einen Platz, den nächsten zuerst. */
  follow(x: number, z: number): void {
    const list = this.works.hills.map(({ area }, i) => ({ i, away: distanceTo(area, x, z) })).sort((a, b) => a.away - b.away);
    for (const [rank, { i, away }] of list.entries()) {
      const scene = this.drawn.get(i);
      if (!scene || (away <= LEAVE && rank < MOST_DRAWN)) continue;
      this.root.remove(scene.root);
      scene.dispose();
      this.drawn.delete(i);
    }
    const next = list.slice(0, MOST_DRAWN).find(({ i, away }) => away < SIGHT && !this.drawn.has(i));
    if (!next) return;
    const scene = this.make(next.i);
    this.drawn.set(next.i, scene);
    this.root.add(scene.root);
  }

  dispose(): void {
    for (const scene of this.drawn.values()) scene.dispose();
    this.drawn.clear();
    this.root.clear();
  }
}
