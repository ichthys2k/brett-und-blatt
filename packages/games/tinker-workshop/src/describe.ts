import { BUILDING, BUILDINGS, WARES } from '@brett-und-blatt/fabrik';
import { WIDTH } from './puzzles';
import type { TinkerMove, TinkerState } from './rules';

export const DIRECTIONS = ['nach rechts', 'nach unten', 'nach links', 'nach oben'] as const;
export const cellName = (at: number): string => `Spalte ${(at % WIDTH) + 1}, Zeile ${Math.floor(at / WIDTH) + 1}`;

export function describeMove(view: TinkerState, move: TinkerMove): string {
  switch (move.type) {
    case 'run': return 'Laufen lassen';
    case 'finish': return 'Fertig';
    case 'undo': return 'Zurücknehmen';
    case 'belt': {
      const first = move.cells[0]!;
      const last = move.cells[move.cells.length - 1]!;
      const what = move.cells.length === 1 ? (first.bridge ? 'Brücke' : 'Bahnfeld') : `Bahn mit ${move.cells.length} Feldern`;
      const end = move.cells.length === 1 ? '' : ` bis ${cellName(last.at)}`;
      const routers = (move.routers ?? []).map((r) => ` mit ${BUILDINGS[BUILDING[r.part]]!.name} auf ${cellName(r.at)}`).join('');
      return `${what} ab ${cellName(first.at)} ${DIRECTIONS[first.dir]}${end}${routers}`;
    }
    case 'place': {
      const sorts = move.part === 'sorter' && move.filter !== undefined ? ` für ${WARES[move.filter]?.name ?? ''}` : '';
      return `${BUILDINGS[BUILDING[move.part]]!.name}${sorts} auf ${cellName(move.at)} setzen`;
    }
    case 'remove': return `Abreißen ab ${cellName(move.cells[0]!)}`;
    case 'configure': {
      const building = view.buildings.find(([id]) => id === move.id);
      const ware = move.filter === null || move.filter === undefined ? '' : `: ${WARES[move.filter]?.name ?? ''}`;
      return `${building ? BUILDINGS[building[1]]!.name : 'Gebäude'} einstellen${ware}`;
    }
  }
}
