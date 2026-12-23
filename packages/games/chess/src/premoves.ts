import type { PremoveSpec, SeatId } from '@brett-und-blatt/engine';
import { Chess } from 'chess.js';
import { PIECE_NAMES } from './describe';
import { turnSeat, type ChessMove, type ChessState, type Promotion } from './rules';

const FILES = 'abcdefgh';
const DIAGONALS = [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const;
const STRAIGHTS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
const LEAPS = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]] as const;

/**
 * Vormerken (#2358): alles, was die eigene Figur nach ihrer Gangart je erreichen könnte, auch Felder mit eigenen
 * Figuren (Zurückschlagen) und hinter Figuren, die noch weggehen. Ob der Zug dann erlaubt ist, prüft das Regelwerk.
 */
export function premoves(view: ChessState, seat: SeatId): PremoveSpec<ChessMove> | null {
  if (view.end) return null;
  const color = seat === turnSeat(view.fen) ? view.fen.split(' ')[1]! : view.fen.split(' ')[1] === 'w' ? 'b' : 'w';
  const forward = color === 'w' ? 1 : -1;
  const home = color === 'w' ? 0 : 7;
  const choices: PremoveSpec<ChessMove>['choices'] = [];
  for (const piece of new Chess(view.fen).board().flat()) {
    if (!piece || piece.color !== color) continue;
    const file = FILES.indexOf(piece.square[0]!);
    const rank = Number(piece.square[1]) - 1;
    const group = `${PIECE_NAMES[piece.type]} ${piece.square}`;
    const add = (f: number, r: number, promotion?: Promotion) => {
      if (f < 0 || f > 7 || r < 0 || r > 7) return;
      const to = `${FILES[f]}${r + 1}`;
      const target = promotion ? `${to}, wird ${PIECE_NAMES[promotion]}` : to;
      const move = { type: 'move' as const, from: piece.square, to, ...(promotion ? { promotion } : {}) };
      choices.push({ move, label: `${group} nach ${target}`, group, target: `nach ${target}` });
    };
    const rays = (directions: readonly (readonly [number, number])[], reach: number) => {
      for (const [df, dr] of directions) for (let n = 1; n <= reach; n++) add(file + df * n, rank + dr * n);
    };
    if (piece.type === 'n') for (const [df, dr] of LEAPS) add(file + df, rank + dr);
    else if (piece.type === 'b') rays(DIAGONALS, 7);
    else if (piece.type === 'r') rays(STRAIGHTS, 7);
    else if (piece.type === 'q') rays([...STRAIGHTS, ...DIAGONALS], 7);
    else if (piece.type === 'k') {
      rays([...STRAIGHTS, ...DIAGONALS], 1);
      if (rank === home && file === 4) {
        add(6, rank);
        add(2, rank);
      }
    } else {
      for (const df of [0, -1, 1]) {
        if (rank + forward === 7 - home) for (const promotion of ['q', 'n', 'r', 'b'] as const) add(file + df, rank + forward, promotion);
        else add(file + df, rank + forward);
      }
      if (rank === home + forward) add(file, rank + 2 * forward);
    }
  }
  return { stamp: '', choices };
}
