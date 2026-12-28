/**
 * Boden unter einem Baufeld. Ein Feld `(x, z)` ist 1 m groß und deckt [x, x+1] × [z, z+1] ab, wie die Baufelder der Fabrik; das
 * Höhenfeld hat nur alle 2 m einen Punkt. Die Ecken dazwischen liegen auf den Dreiecken des Geländenetzes (Teilung wie `heightAt`),
 * gerechnet in halben Zentimetern, damit alles ganzzahlig bleibt.
 */
import { CELL_M, type Cm, type HeightField } from '@brett-und-blatt/gelaende';

export interface FarmGround {
  field: Pick<HeightField, 'cm' | 'surface'>;
  /** Wasserspiegel in Zentimetern; die Welt gibt ihn vor. */
  waterCm: Cm;
}

/** Größter Höhenunterschied der vier Ecken (cm), bis zu dem man das eine oder andere noch anlegen kann. Startwerte. */
export const FENCE_MAX_RISE: Cm = 100;
export const PASTURE_MAX_RISE: Cm = 50;
export const FIELD_MAX_RISE: Cm = 25;

/** Auf diesen Stoffen wächst etwas: Erde und Lehm (Nummern aus `MATERIALS`). Unberührter Boden trägt Gras. */
export const TILLABLE: readonly number[] = [1, 2];

export interface CellGround {
  /** Höhenunterschied der Ecken in cm (auf halbe genau). */
  rise: number;
  wet: boolean;
  /** Kann man hier ackern (Erde oder Lehm)? Ob es eben genug ist, sagt `rise`. */
  soil: boolean;
}

/** Höhe der Feldecke `(x, z)` in halben Zentimetern. */
function corner2(field: Pick<HeightField, 'cm'>, x: number, z: number): number {
  const i = Math.floor(x / CELL_M);
  const j = Math.floor(z / CELL_M);
  const u = x - i * CELL_M;
  const v = z - j * CELL_M;
  if (!u && !v) return field.cm(i, j) * 2;
  if (!v) return field.cm(i, j) + field.cm(i + 1, j);
  if (!u) return field.cm(i, j) + field.cm(i, j + 1);
  return field.cm(i + 1, j) + field.cm(i, j + 1);
}

export function cellGround({ field, waterCm }: FarmGround, x: number, z: number): CellGround {
  const corners = [corner2(field, x, z), corner2(field, x + 1, z), corner2(field, x, z + 1), corner2(field, x + 1, z + 1)];
  const low = Math.min(...corners);
  // Die vier Punkte des 2-m-Quadrats, in dem das Feld liegt, haben je einen eigenen Stoff; es zählt die Ecke auf dem Rasterpunkt.
  const i = Math.floor((x + 1) / CELL_M);
  const j = Math.floor((z + 1) / CELL_M);
  const surface = field.surface(i, j);
  return { rise: (Math.max(...corners) - low) / 2, wet: low <= waterCm * 2, soil: !surface || TILLABLE.includes(surface.material) };
}
