/**
 * Tischbeschreibung (Tisch-Baukasten S1, #964): 24 Punkte auf drei Ringen, Steine im Vorrat neben
 * dem Brett. Weg einer Handlung: Herkunft (Vorrat oder Stein), Ziel, dann ggf. die zu schlagenden Steine.
 */
import type { PieceLook, Spot, TableAction, TableObject, TableSpec, Zone } from '@brett-und-blatt/engine';
import type { MillMove, MillState } from './rules';

const BOARD = 0.42;
const STEPS: [number, number][] = [
  [0, 0],
  [1, 0],
  [2, 0],
  [2, 1],
  [2, 2],
  [1, 2],
  [0, 2],
  [0, 1],
];

/** Lage eines Punkts [x, z] (m) wie bisher in der VR-App. */
export function millPoint(point: number): [number, number] {
  const ring = Math.floor(point / 8);
  const [px, py] = STEPS[point % 8]!;
  const step = 3 - ring;
  return [((ring + px * step) / 6 - 0.5) * BOARD * 0.9, ((ring + py * step) / 6 - 0.5) * BOARD * 0.9];
}

function millLines(): [number, number][] {
  const lines: [number, number][] = [];
  for (let p = 0; p < 24; p++) {
    const ring = Math.floor(p / 8);
    const j = p % 8;
    lines.push([p, ring * 8 + ((j + 1) % 8)]);
    if (j % 2 === 1 && ring < 2) lines.push([p, p + 8]);
  }
  return lines;
}

// Je Spielerfarbe ein eigenes Modell mit fertiger Holzfarbe (TextureCraft, #1551), nichts wird eingefärbt.
const look = (seat: number): PieceLook => ({ shape: 'stone', model: seat === 0 ? 'mill.stein-hell' : 'mill.stein-dunkel', color: seat === 0 ? 'light' : 'dark' });
const supplyId = (seat: number) => `vorrat-${seat}`;

export function table(view: MillState, moves: readonly MillMove[], seat: number | null): TableSpec {
  const zones: Zone[] = [
    { kind: 'points', id: 'brett', points: Array.from({ length: 24 }, (_, p) => millPoint(p)), lines: millLines(), plate: [BOARD + 0.02, BOARD + 0.02], color: '#c49a6c' },
    ...[0, 1].map((s): Zone => ({ kind: 'supply', id: supplyId(s), owner: s, at: [(s === 0 ? 1 : -1) * (BOARD / 2 + 0.03), -BOARD / 2 + 0.02], style: 'row', piece: look(s) })),
  ];
  const objects: TableObject[] = [
    ...view.cells.flatMap((owner, p) => (owner === null ? [] : [{ id: `muehle-${p}-${owner}`, ...look(owner), spot: { zone: 'brett', at: p }, ...(view.lastMove?.to === p ? { mark: 'last' as const } : {}) }])),
    ...[0, 1].flatMap((s) => Array.from({ length: view.inHand[s as 0 | 1] }, (_, k) => ({ id: `vorrat-${s}-${k}`, ...look(s), spot: { zone: supplyId(s), at: k } }))),
  ];
  const actions: TableAction[] = [];
  if (seat !== null) {
    moves.forEach((m, i) => {
      const from: Spot = m.type === 'place' ? { zone: supplyId(seat), at: 0 } : { zone: 'brett', at: m.from };
      actions.push({ kind: 'move', path: [from, { zone: 'brett', at: m.to }, ...m.remove.map((r) => ({ zone: 'brett', at: r }))], move: i });
    });
  }
  return { zones, objects, actions };
}
