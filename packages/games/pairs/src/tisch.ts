/**
 * Tischbeschreibung (Tisch-Baukasten S3f, #966): die Karten liegen im Raster, verdeckt mit rotem Rücken, offene mit
 * ihrem Wort bzw. Bild; genommene Paare sind vom Tisch. Aufdecken = Karte antippen.
 */
import type { TableAction, TableObject, TableSpec, Zone } from '@brett-und-blatt/engine';
import { faceOf } from './content';
import type { PairsMove, PairsState } from './rules';

export function table(view: PairsState, moves: readonly PairsMove[], seat: number | null): TableSpec {
  const cell = Math.min(0.085, 0.5 / Math.max(view.cols, view.rows));
  const zones: Zone[] = [{ kind: 'grid', id: 'karten', cols: view.cols, rows: view.rows, cell, plate: [view.cols * cell + 0.03, view.rows * cell + 0.03], color: '#3f2a18', finish: {} }];
  const objects: TableObject[] = [];
  view.faces.forEach((face, i) => {
    const status = view.status[i];
    if (typeof status === 'object') return;
    objects.push({
      kind: 'tile',
      id: `karte-${i}-${status}`,
      spot: { zone: 'karten', at: i },
      label: face ? faceOf(view.set, face.pair, face.side, view.custom) : '',
      background: face ? '#fbf5e6' : '#7a1f1a',
    });
  });
  const actions: TableAction[] = [];
  if (seat !== null) moves.forEach((m, i) => actions.push({ kind: 'flip', path: [{ zone: 'karten', at: m.card }], move: i }));
  return { zones, objects, actions, hint: `Paare: ${view.scores.join(' : ')}` };
}
