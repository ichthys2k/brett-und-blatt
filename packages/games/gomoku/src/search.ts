/**
 * Kurze Vorausschau für die schwere Stufe: Alpha-Beta über die aussichtsreichsten Felder.
 * Bewertet werden alle Fünferfenster des Bretts; die Arbeit je Zug ist durch Tiefe und Breite begrenzt
 * (keine Uhr, gleiche Stellung ergibt denselben Zug).
 */
import { DIRECTIONS, WIN_LENGTH } from './rules';

/** Wert eines Fensters, in dem nur eine Farbe liegt, nach Zahl der Steine. */
const WEIGHT = [0, 1, 12, 150, 2000, 0];
const WIN = 1_000_000_000;
export const SEARCH_DEPTH = 4;
const ROOT_WIDTH = 12;
const WIDTH = 8;

interface Board {
  size: number;
  cells: (number | null)[];
  /** Fenster (je fünf Felder) und je Feld die Fenster, in denen es liegt. */
  windows: number[][];
  at: number[][];
  /** Steine je Fenster: `[Platz 0, Platz 1]`. */
  counts: [number[], number[]];
}

function createBoard(size: number, cells: readonly (number | null)[]): Board {
  const windows: number[][] = [];
  const at: number[][] = Array.from({ length: size * size }, () => []);
  for (let row = 0; row < size; row++) {
    for (let col = 0; col < size; col++) {
      for (const [dc, dr] of DIRECTIONS) {
        const endCol = col + dc * (WIN_LENGTH - 1);
        const endRow = row + dr * (WIN_LENGTH - 1);
        if (endCol < 0 || endCol >= size || endRow < 0 || endRow >= size) continue;
        const window = Array.from({ length: WIN_LENGTH }, (_, i) => (row + dr * i) * size + col + dc * i);
        for (const cell of window) at[cell]!.push(windows.length);
        windows.push(window);
      }
    }
  }
  const counts: [number[], number[]] = [windows.map((w) => w.filter((c) => cells[c] === 0).length), windows.map((w) => w.filter((c) => cells[c] === 1).length)];
  return { size, cells: [...cells], windows, at, counts };
}

function put(board: Board, cell: number, seat: 0 | 1 | null): void {
  const before = board.cells[cell];
  board.cells[cell] = seat;
  for (const w of board.at[cell]!) {
    if (before === 0 || before === 1) board.counts[before][w]!--;
    if (seat !== null) board.counts[seat][w]!++;
  }
}

/** Wie viel ein Stein auf diesem Feld bringt: eigene Fenster ausbauen und fremde zustellen. */
function gain(board: Board, cell: number, seat: 0 | 1): number {
  let score = 0;
  for (const w of board.at[cell]!) {
    const own = board.counts[seat][w]!;
    const other = board.counts[1 - seat]![w]!;
    if (other === 0) score += own === WIN_LENGTH - 1 ? WIN / 10 : WEIGHT[own + 1]! * 2;
    else if (own === 0) score += other === WIN_LENGTH - 1 ? WIN / 100 : WEIGHT[other + 1]!;
  }
  return score;
}

/** Freie Felder höchstens zwei Schritte von einem Stein entfernt, die besten zuerst. */
function candidates(board: Board, seat: 0 | 1, width: number): number[] {
  const { size, cells } = board;
  const near = new Set<number>();
  cells.forEach((stone, cell) => {
    if (stone === null) return;
    const col = cell % size;
    const row = Math.floor(cell / size);
    for (let r = Math.max(0, row - 2); r <= Math.min(size - 1, row + 2); r++) {
      for (let c = Math.max(0, col - 2); c <= Math.min(size - 1, col + 2); c++) if (cells[r * size + c] === null) near.add(r * size + c);
    }
  });
  return [...near]
    .map((cell) => ({ cell, score: gain(board, cell, seat) }))
    .sort((a, b) => b.score - a.score || a.cell - b.cell)
    .slice(0, width)
    .map((c) => c.cell);
}

/** Stellung aus Sicht von `seat`, der gerade am Zug ist. */
function evaluate(board: Board, seat: 0 | 1): number {
  let own = 0;
  let other = 0;
  const threats = new Set<number>();
  for (let w = 0; w < board.windows.length; w++) {
    const mine = board.counts[seat][w]!;
    const theirs = board.counts[1 - seat]![w]!;
    if (mine > 0 && theirs === 0) {
      // Vier eigene und am Zug: Der fünfte Stein folgt sofort.
      if (mine === WIN_LENGTH - 1) return WIN / 2;
      own += WEIGHT[mine]!;
    } else if (theirs > 0 && mine === 0) {
      if (theirs === WIN_LENGTH - 1) threats.add(board.windows[w]!.find((c) => board.cells[c] === null)!);
      other += WEIGHT[theirs]!;
    }
  }
  // Zwei verschiedene Gewinnfelder des Gegners lassen sich nicht beide zustellen.
  if (threats.size > 1) return -WIN / 2;
  return own * 1.5 - other;
}

function negamax(board: Board, seat: 0 | 1, depth: number, alpha: number, beta: number): number {
  if (depth === 0) return evaluate(board, seat);
  const moves = candidates(board, seat, WIDTH);
  if (moves.length === 0) return 0;
  let best = -Infinity;
  for (const cell of moves) {
    put(board, cell, seat);
    const won = board.at[cell]!.some((w) => board.counts[seat][w] === WIN_LENGTH);
    // Frühere Siege zählen mehr.
    const score = won ? WIN + depth : -negamax(board, (1 - seat) as 0 | 1, depth - 1, -beta, -alpha);
    put(board, cell, null);
    if (score > best) best = score;
    if (score > alpha) alpha = score;
    if (alpha >= beta) break;
  }
  return best;
}

/** Bestes Feld für `seat`; `null` auf leerem Brett. */
export function searchCell(size: number, cells: readonly (number | null)[], seat: 0 | 1): number | null {
  const board = createBoard(size, cells);
  let bestCell: number | null = null;
  let bestScore = -Infinity;
  for (const cell of candidates(board, seat, ROOT_WIDTH)) {
    put(board, cell, seat);
    const score = -negamax(board, (1 - seat) as 0 | 1, SEARCH_DEPTH - 1, -Infinity, -bestScore);
    put(board, cell, null);
    if (score > bestScore) {
      bestScore = score;
      bestCell = cell;
    }
  }
  return bestCell;
}
