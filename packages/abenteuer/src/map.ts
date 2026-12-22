/** Die Wegkarte eines Akts: zehn Reihen und der Wächter, mit Gabelungen, deren Wege sich nie kreuzen. */
import type { Rng } from '@brett-und-blatt/engine';

export type NodeType = 'encounter' | 'event' | 'campfire' | 'merchant' | 'trial' | 'treasure' | 'guardian';

export interface MapNode {
  /** `Reihe-Spalte`. */
  id: string;
  row: number;
  col: number;
  type: NodeType;
  /** Kennungen der erreichbaren Felder in der nächsten Reihe. */
  next: string[];
}

export const NODE_NAMES: Record<NodeType, string> = {
  encounter: 'Begegnung', event: 'Märchen', campfire: 'Lagerfeuer', merchant: 'Händlerin', trial: 'Prüfung', treasure: 'Schatz', guardian: 'Wächter',
};

type Weights = Partial<Record<NodeType, number>>;

/** Je Reihe die möglichen Arten mit Gewicht. */
const ROWS: Weights[] = [
  { encounter: 1 },
  { encounter: 3, event: 2 },
  { encounter: 3, event: 2 },
  { encounter: 3, event: 2, merchant: 2 },
  { encounter: 3, event: 1, campfire: 2, trial: 2 },
  { treasure: 1 },
  { encounter: 3, event: 2, merchant: 2, trial: 1 },
  { encounter: 2, event: 2, campfire: 1, trial: 2 },
  { encounter: 3, event: 2, merchant: 2 },
  { campfire: 1 },
];
export const MAP_ROWS = ROWS.length;

function pickType(weights: Weights, rng: Rng): NodeType {
  const entries = Object.entries(weights) as [NodeType, number][];
  let roll = rng.next() * entries.reduce((sum, [, w]) => sum + w, 0);
  return (entries.find(([, w]) => (roll -= w) < 0) ?? entries[0]!)[0];
}

/** Alle Reihen einschließlich des Wächters (letzte Reihe, ein Feld). */
export function createMap(rng: Rng): MapNode[][] {
  const rows: MapNode[][] = ROWS.map((weights, row) => {
    const width = row === 0 ? 2 + rng.int(2) : 2 + rng.int(3);
    return Array.from({ length: width }, (_, col) => ({ id: `${row}-${col}`, row, col, type: pickType(weights, rng), next: [] }));
  });
  rows.push([{ id: `${ROWS.length}-0`, row: ROWS.length, col: 0, type: 'guardian', next: [] }]);
  // Zwei Reihen werden wie eine Treppe verbunden: beide Spalten wandern nur vorwärts. So kreuzt sich nichts,
  // und jedes Feld hat einen Weg hinein und hinaus.
  for (let row = 0; row < rows.length - 1; row++) {
    const from = rows[row]!;
    const to = rows[row + 1]!;
    let a = 0;
    let b = 0;
    for (;;) {
      from[a]!.next.push(to[b]!.id);
      const canA = a < from.length - 1;
      const canB = b < to.length - 1;
      if (!canA && !canB) break;
      const roll = rng.next();
      if (canA && canB && roll < 0.5) {
        a++;
        b++;
      } else if (canA && (!canB || roll < 0.75)) a++;
      else b++;
    }
  }
  // Mindestens eine Händlerin liegt in jedem Akt.
  if (!rows.some((r) => r.some((n) => n.type === 'merchant'))) rng.pick(rows[rng.pick([3, 6, 8])]!).type = 'merchant';
  return rows;
}
