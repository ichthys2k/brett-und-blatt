/**
 * Tischbeschreibung (Tisch-Baukasten S3d, #966): Zahlenplättchen 1 bis n in einem Raster, eingefärbt nach
 * Besitzer; freie Zahlen, die man nehmen darf, leuchten. Nehmen = Plättchen antippen.
 */
import type { TableAction, TableObject, TableSpec, Zone } from '@brett-und-blatt/engine';
import type { FactorGridMove, FactorGridState } from './rules';

const OWNER = ['#3a6fb0', '#a32a1c'];

export function table(view: FactorGridState, moves: readonly FactorGridMove[], seat: number | null): TableSpec {
  const cols = view.size <= 36 ? 6 : 10;
  const rows = Math.ceil(view.size / cols);
  const cell = Math.min(0.066, 0.46 / Math.max(cols, rows));
  const zones: Zone[] = [{ kind: 'grid', id: 'brett', cols, rows, cell, plate: [cols * cell + 0.03, rows * cell + 0.03], color: '#3f2a18', finish: {} }];
  const objects: TableObject[] = view.owners.map((owner, i) => ({
    kind: 'tile' as const,
    id: `zahl-${i + 1}`,
    spot: { zone: 'brett', at: i },
    label: String(i + 1),
    background: owner === null ? '#efe3c8' : OWNER[owner]!,
    color: owner === null ? '#1d1510' : '#fbf5e6',
    ...(view.lastPick === i + 1 ? { mark: 'last' as const } : {}),
  }));
  const actions: TableAction[] = [];
  if (seat !== null) moves.forEach((m, i) => actions.push({ kind: 'tap', path: [{ zone: 'brett', at: m.number - 1 }], move: i }));
  return { zones, objects, actions, hint: `Punkte: ${view.scores[0]} : ${view.scores[1]}` };
}
