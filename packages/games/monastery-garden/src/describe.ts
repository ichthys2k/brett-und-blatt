/** Zugtexte (#335): kurze deutsche Beschreibung eines Zugs, auch für den Bildschirmleser. */
import { crossResult } from '@brett-und-blatt/hof';
import { cellName, growsNow, plantName, type Cell, type GardenMove, type GardenState } from './rules';

const plantAt = (garden: readonly Cell[] | undefined, cell: number) => {
  const t = garden?.[cell];
  return t && t !== 'well' ? t.plant : null;
};

export function describeMove(view: GardenState, move: GardenMove): string {
  if (move.type === 'place') {
    const how = growsNow(move.plant, view.season) ? 'wächst an' : 'bleibt kümmerlich';
    return `${plantName(move.plant)} auf ${cellName(move.cell)} (${how})`;
  }
  const garden = view.gardens[view.turn];
  const a = plantAt(garden, move.a);
  const b = plantAt(garden, move.b);
  const child = a && b ? crossResult(a, b) : undefined;
  return `Kreuzen: ${a ? plantName(a) : '?'} ${cellName(move.a)} × ${b ? plantName(b) : '?'} ${cellName(move.b)} → ${child?.name ?? 'Kreuzung'} auf ${cellName(move.cell)}`;
}
