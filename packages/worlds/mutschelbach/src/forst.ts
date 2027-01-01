import { CELL_M, Forest, SLOT_CELLS, TILE_M, freezeForest, nearestSlot, type ForestState, type FrozenForest, type Region, type SpeciesId, type Tree } from '@brett-und-blatt/gelaende';
import { hash2 } from './rng';
import { traufWald } from './trauf';

/*
 * Anschluss des Walds zum Fällen und Pflanzen (`packages/gelaende`, `Forest`) an Mutschelbach: welcher Baum des Hangwalds auf welchem
 * Platz steht, und die Quelle, aus der die Bühne die Bäume eines offenen Gebiets liest. Rein, ohne three.
 */

/** Hält den Wald, den die Bühne gerade zeigt. `null` = die Welt ohne Holzschlag. Wer führt, stellt auch die Uhr (Takte zu 1/20 s). */
export class ForestSource {
  private current: Forest | null = null;
  private clock: () => number = () => 0;
  private swaps = 0;
  private free: readonly { x0: number; z0: number; x1: number; z1: number }[] = [];

  get forest(): Forest | null {
    return this.current;
  }

  get now(): number {
    return this.clock();
  }

  /** Zählt Wechsel des Walds. */
  get epoch(): number {
    return this.swaps;
  }

  set(forest: Forest | null, clock: () => number = () => 0): void {
    this.clock = clock;
    if (forest === this.current) return;
    this.current = forest;
    this.swaps += 1;
  }

  /** Freie Flächen (Bauplätze): Dort zeigt sich nur, was selbst gepflanzt wurde. Der Stand des Walds bleibt, wie er ist. */
  clear(frei: readonly { x0: number; z0: number; x1: number; z1: number }[]): void {
    if (frei.length === 0 && this.free.length === 0) return;
    this.free = frei;
    this.swaps += 1;
  }

  /** Steht dieser Baum oder Stumpf gerade nicht da, weil dort gebaut ist? */
  hides(t: Tree): boolean {
    if (this.free.length === 0 || this.current?.planted(t.i, t.j)) return false;
    const { x, z } = treePlace(t);
    return this.free.some((r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1);
  }

  /** Kommen die Bäume an dieser Stelle aus dem offenen Wald? Dann zeigt die Welt dort ihre eigenen nicht. */
  covers(x: number, z: number): boolean {
    const r = this.current?.region;
    return r !== undefined && x >= r.tx * TILE_M && x < (r.tx + r.tw) * TILE_M && z >= r.tz * TILE_M && z < (r.tz + r.th) * TILE_M;
  }
}

/** Der Wald der gespielten Welt. */
export const forestSource = new ForestSource();

/** Ein Platz und seine acht Nachbarn. */
const NACHBARN = [-1, 0, 1].flatMap((a) => [-1, 0, 1].map((b) => [a, b] as const));

let slope: Map<string, SpeciesId> | null = null;

/** Art des Baums, der im Hangwald am nächsten Platz steht; `null` = keiner. Immer aus der vollen Dichte, auf jedem Gerät gleich. */
export function slopeTreeAt(i: number, j: number): SpeciesId | null {
  if (!slope) {
    slope = new Map();
    for (const k of traufWald()) {
      const s = nearestSlot(k.x, k.z);
      // Ist der Platz schon vergeben, der nächste freie daneben.
      const frei = NACHBARN.map(([a, b]) => ({ i: s.i + a * SLOT_CELLS, j: s.j + b * SLOT_CELLS }))
        .filter((p) => !slope!.has(`${p.i},${p.j}`))
        .sort((p, q) => Math.hypot(p.i * CELL_M - k.x, p.j * CELL_M - k.z) - Math.hypot(q.i * CELL_M - k.x, q.j * CELL_M - k.z))[0];
      if (frei) slope.set(`${frei.i},${frei.j}`, k.nadel ? 2 : 1);
    }
  }
  return slope.get(`${i},${j}`) ?? null;
}

/** Öffnet ein Gebiet des Hangwalds: beim ersten Mal wird der Wald festgeschrieben, danach gilt die Abschrift. */
export function openForest(region: Region, soil: (i: number, j: number) => boolean, saved?: { natural: FrozenForest; state: ForestState }): { forest: Forest; natural: FrozenForest } {
  const natural = saved?.natural ?? freezeForest(region, slopeTreeAt);
  return { forest: new Forest(region, natural, soil, saved?.state), natural };
}

/** Kronenhalbmesser je Größe (Meter); ein Stumpf hat keine Krone. */
const CROWN = [0, 0.7, 2.1, 3.7] as const;

export interface TreePlace {
  x: number;
  z: number;
  /** Halbmesser der Krone, bei einem Stumpf der des Stamms. */
  r: number;
  dreh: number;
  /** 0..1, wie `Krone.farbe`. */
  farbe: number;
}

/** Wo und wie groß ein Baum gezeichnet wird: etwas neben seinem Platz, damit der Wald nicht in Reihen steht. */
export function treePlace(t: Tree): TreePlace {
  const w = (n: number) => hash2(4100 + n, t.i, t.j);
  const size = 0.85 + w(3) * 0.35;
  return { x: t.i * CELL_M + (w(1) - 0.5) * 2.2, z: t.j * CELL_M + (w(2) - 0.5) * 2.2, r: (t.stage === 0 ? 0.45 : CROWN[t.stage]) * size, dreh: w(4) * Math.PI * 2, farbe: w(5) };
}
