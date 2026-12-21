/*
 * Planen mit Geisterbildern (Strategie-UI S4 #2130): Einrasten, Kollision, Geisterliste und „Bauen lassen“. Rein; die Welt
 * entscheidet über Kosten und Vorhandenes, die Funktionen rechnen nur mit Zellen. Gewaltfrei: Nichts wird zerstört.
 */
import type { Cell } from './area';

export interface Placed {
  id: string;
  type: string;
  x: number;
  y: number;
  /** Vierteldrehungen 0–3. */
  rot: number;
}

export interface GhostPlan {
  ghosts: readonly Placed[];
}

/** Rastet einen Punkt (Mitte des Zeigers in Zellen) auf die Zelle darunter; ohne Raster auf halbe Zellen. */
export function snapPoint(p: { x: number; y: number }, snap: boolean): Cell | { x: number; y: number } {
  return snap ? { x: Math.floor(p.x), y: Math.floor(p.y) } : { x: Math.round(p.x * 2) / 2, y: Math.round(p.y * 2) / 2 };
}

export type PlaceProblem = 'outside' | 'occupied';

/** Warum ein Teil nicht auf die Zelle passt; `null` heißt: frei. Wege dürfen sich überlagern (`allowOverlap`). */
export function placeProblem(cell: Cell, world: { w: number; h: number }, taken: readonly Cell[], allowOverlap = false): PlaceProblem | null {
  if (cell.x < 0 || cell.y < 0 || cell.x >= world.w || cell.y >= world.h) return 'outside';
  if (!allowOverlap && taken.some((t) => t.x === cell.x && t.y === cell.y)) return 'occupied';
  return null;
}

export const PLACE_PROBLEM_TEXT: Readonly<Record<PlaceProblem, string>> = { outside: 'Außerhalb der Welt', occupied: 'Hier steht schon etwas' };

export const rotateQuarter = (rot: number, by = 1): number => (((rot + by) % 4) + 4) % 4;

/** Spiegelt eine Vierteldrehung an der senkrechten oder waagerechten Achse (für Bauplan-Stempel). */
export function mirrorRot(rot: number, axis: 'x' | 'y'): number {
  const r = rotateQuarter(rot, 0);
  if (axis === 'x') return r === 0 ? 2 : r === 2 ? 0 : r;
  return r === 1 ? 3 : r === 3 ? 1 : r;
}

/** Fügt ein Geisterbild hinzu; auf einer Zelle liegt höchstens eines (das neue ersetzt das alte). */
export function addGhost(plan: GhostPlan, g: Placed): GhostPlan {
  return { ghosts: [...plan.ghosts.filter((o) => !(o.x === g.x && o.y === g.y && o.type === g.type)), g] };
}

/**
 * „Bauen lassen“: teilt Geisterbilder in baubare und wartende. `afford` sagt, ob die Kosten eines Teils noch gedeckt sind
 * (die Welt zieht sie Stück für Stück ab); wer nicht gedeckt ist, bleibt Geisterbild.
 */
export function buildGhosts(plan: GhostPlan, afford: (g: Placed) => boolean): { built: Placed[]; waiting: Placed[] } {
  const built: Placed[] = [];
  const waiting: Placed[] = [];
  for (const g of plan.ghosts) (afford(g) ? built : waiting).push(g);
  return { built, waiting };
}
