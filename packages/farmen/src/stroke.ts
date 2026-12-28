/** Ein Handgriff: das Stück auf dem gezielten Feld setzen oder wegnehmen. Wiederholen ändert nichts, so läuft man Reihen ab. */
import { place, remove, type FarmArea, type FarmCells, type Piece, type PlaceRefusal } from './cells';
import type { FarmGround } from './ground';
import { animalRoom, type Farms } from './find';

export interface Stroke {
  cells: FarmCells;
  area: FarmArea;
  ground: FarmGround;
  piece: Piece;
  /** Wegnehmen statt setzen. */
  take: boolean;
  aim: { x: number; z: number };
  feet: { x: number; z: number };
}

export type StrokeRefusal = Exclude<PlaceRefusal, 'occupied'> | 'feet';

export function stroke({ cells, area, ground, piece, take, aim, feet }: Stroke): { cells: FarmCells; refusal: StrokeRefusal | null } {
  const x = Math.floor(aim.x);
  const z = Math.floor(aim.z);
  if (take) return { cells: remove(cells, x, z).cells, refusal: null };
  // Niemand zäunt sich selbst ein.
  if (piece !== 'field' && x === Math.floor(feet.x) && z === Math.floor(feet.z)) return { cells, refusal: 'feet' };
  const done = place(cells, area, ground, x, z, piece);
  // Schon belegt ist kein Fehler: Gehalten trifft man Gesetztes immer wieder.
  return { cells: done.cells, refusal: done.refusal === 'occupied' ? null : done.refusal };
}

export const REFUSAL_TEXT: Record<StrokeRefusal, string> = {
  outside: 'Hier endet die Baufläche.',
  wet: 'Hier ist es zu nass.',
  steep: 'Hier ist es zu steil. Ebne den Boden zuerst.',
  soil: 'Auf diesem Boden wächst nichts.',
  feet: 'Geh einen Schritt zur Seite.',
};

/** Ein Satz zum Stand, `null` = noch nichts gebaut. */
export function farmSummary({ pens, fields, openEnds }: Farms): string | null {
  const parts: string[] = [];
  const ready = pens.filter((p) => p.gates > 0);
  if (ready.length > 0) {
    const room = (animal: 'chicken' | 'sheep') => ready.reduce((sum, pen) => sum + animalRoom(pen, animal), 0);
    parts.push(`${ready.length === 1 ? '1 Gehege' : `${ready.length} Gehege`}: Platz für ${room('chicken')} Hühner oder ${room('sheep')} Schafe`);
  }
  if (pens.length > ready.length) parts.push('Einem Gehege fehlt das Tor');
  if (pens.length === 0 && openEnds.length > 0) parts.push('Der Zaun ist noch offen');
  const tilled = fields.reduce((sum, f) => sum + f.usable, 0);
  if (tilled > 0) parts.push(`Acker: ${tilled} m²`);
  return parts.length > 0 ? `${parts.join('. ')}.` : null;
}
