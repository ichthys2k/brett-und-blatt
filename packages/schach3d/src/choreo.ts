/**
 * Reine Hilfen des 3D-Schachs (#710): Stellung aus dem FEN-Text, Felder als Zahlen und welche Figuren
 * bei einem Zug laufen, springen oder geschlagen werden. Ohne three.js, damit Tests und VR sie nutzen können.
 *
 * Felder sind wie im 2D-Schach nummeriert: 0 = a8, 7 = h8, 56 = a1, 63 = h1.
 */

export type PieceType = 'k' | 'q' | 'r' | 'b' | 'n' | 'p';

export interface BoardPiece {
  type: PieceType;
  white: boolean;
}

/** Ein gespielter Zug, wie ihn chess.js ausführlich liefert (nur die Felder, die das Brett braucht). */
export interface PlayedMove {
  from: string;
  to: string;
  piece: string;
  color: 'w' | 'b';
  captured?: string;
  /** chess.js-Kennbuchstaben: k/q Rochade, e en passant, c Schlagen, p Umwandlung, n/b normal. */
  flags: string;
  promotion?: string;
  /** Stellung nach dem Zug. */
  after: string;
}

/** Was bei einem Zug auf dem Brett geschieht. */
export interface MoveSteps {
  /** Die ziehende Figur. */
  mover: { from: number; to: number };
  /** Bei der Rochade läuft der Turm mit. */
  rook?: { from: number; to: number };
  /** Feld der geschlagenen Figur (bei en passant nicht das Zielfeld). */
  victim?: number;
  /** Springer springen statt zu laufen. */
  jump: boolean;
}

const FILES = 'abcdefgh';

export function squareIndex(name: string): number {
  const file = FILES.indexOf(name[0] ?? '');
  const rank = Number(name[1]);
  if (file < 0 || !(rank >= 1 && rank <= 8)) return -1;
  return (8 - rank) * 8 + file;
}

export function squareName(index: number): string {
  return `${FILES[index % 8]}${8 - Math.floor(index / 8)}`;
}

/** Figuren aus dem ersten Teil des FEN-Texts. */
export function parsePlacement(fen: string): Map<number, BoardPiece> {
  const pieces = new Map<number, BoardPiece>();
  const rows = (fen.split(' ')[0] ?? '').split('/');
  rows.forEach((row, r) => {
    let file = 0;
    for (const ch of row) {
      if (/\d/.test(ch)) file += Number(ch);
      else {
        const type = ch.toLowerCase();
        if ('kqrbnp'.includes(type)) pieces.set(r * 8 + file, { type: type as PieceType, white: ch !== type });
        file++;
      }
    }
  });
  return pieces;
}

export function moveSteps(move: PlayedMove): MoveSteps {
  const from = squareIndex(move.from);
  const to = squareIndex(move.to);
  const steps: MoveSteps = { mover: { from, to }, jump: move.piece === 'n' };
  if (move.flags.includes('k') || move.flags.includes('q')) {
    const rank = move.color === 'w' ? 7 : 0;
    const kingside = move.flags.includes('k');
    steps.rook = kingside ? { from: rank * 8 + 7, to: rank * 8 + 5 } : { from: rank * 8, to: rank * 8 + 3 };
  }
  if (move.captured) steps.victim = move.flags.includes('e') ? to + (move.color === 'w' ? 8 : -8) : to;
  return steps;
}

/**
 * Welche neuen Züge nacheinander gezeigt werden: Kommen nach der bisher gezeigten Stellung bis zu drei Züge
 * hinzu (der Bot antwortet schnell), laufen sie der Reihe nach; sonst (neue Partie, Rückblick, Sprung)
 * springt das Brett ohne Animation auf die neue Stellung.
 */
export function pendingMoves(moves: readonly PlayedMove[], shownCount: number, shownFen: string | null): PlayedMove[] | null {
  const added = moves.length - shownCount;
  if (added <= 0 || added > 3) return null;
  const before = shownCount === 0 ? null : moves[shownCount - 1]!.after;
  if (shownCount > 0 && before !== shownFen) return null;
  return moves.slice(shownCount);
}

/** Zeiger ein Feld weiter (Richtung wie auf dem Bildschirm); ohne Zeiger beginnt er bei der Auswahl oder vor dem König. */
export function stepCursor(cursor: number | null, direction: 'up' | 'down' | 'left' | 'right', flipped: boolean, selected: number | null = null): number {
  const start = cursor ?? selected ?? (flipped ? 12 : 52);
  if (cursor === null) return start;
  const [dc, dr] = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[direction];
  const sign = flipped ? -1 : 1;
  const col = Math.min(7, Math.max(0, (start % 8) + dc * sign));
  const row = Math.min(7, Math.max(0, Math.floor(start / 8) + dr * sign));
  return row * 8 + col;
}
