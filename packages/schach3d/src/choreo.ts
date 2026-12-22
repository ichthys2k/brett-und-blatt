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

const CAPTURE_ORDER: PieceType[] = ['q', 'r', 'b', 'n', 'p'];

/**
 * Geschlagene Figuren einer Farbe (wie die Leisten im 2D-Schach): Anfangsbestand minus Figuren auf dem Brett,
 * wertvollste zuerst. Umwandlungen zählen nicht als geschlagen – eine zweite Dame war vorher ein Bauer.
 */
export function capturedPieces(fen: string, white: boolean, startFen?: string): PieceType[] {
  const count = (placement: string) => {
    const counts: Record<PieceType, number> = { k: 0, q: 0, r: 0, b: 0, n: 0, p: 0 };
    for (const piece of parsePlacement(placement).values()) if (piece.white === white) counts[piece.type]++;
    return counts;
  };
  const base = startFen ? count(startFen) : { k: 1, q: 1, r: 2, b: 2, n: 2, p: 8 };
  const left = count(fen);
  let promoted = 0;
  for (const type of ['q', 'r', 'b', 'n'] as const) promoted += Math.max(0, left[type] - base[type]);
  return CAPTURE_ORDER.flatMap((type) => {
    const missing = type === 'p' ? base.p - left.p - promoted : base[type] - left[type];
    return Array.from({ length: Math.max(0, missing) }, () => type);
  });
}

/** Mitte der Ablagebretter links und rechts neben dem Brett (Brett-Einheiten: ein Feld = 1). */
export const TRAY_X = 6.06;

/**
 * Platz einer geschlagenen Figur auf ihrem Ablagebrett: Weiße liegen links (aus Sicht von Weiß), Schwarze rechts,
 * je zwei Spalten à acht Plätze – die innere, brettnahe Spalte füllt sich zuerst, von der eigenen Seite her.
 */
export function traySpot(white: boolean, slot: number): { x: number; z: number } {
  const column = Math.floor(slot / 8);
  const row = slot % 8;
  const side = white ? -1 : 1;
  const x = side * (TRAY_X + (column === 0 ? -0.38 : 0.38));
  const z = white ? 3.5 - row : -3.5 + row;
  return { x, z };
}

/**
 * Zeichnet der Browser WebGL ohne Grafikkarte (SwiftShader, llvmpipe, „Microsoft Basic Render Driver“ …)?
 * Dann wird jede Bildzeile vom Prozessor berechnet; das 3D-Brett spart dort an Auflösung und Schatten.
 */
export function isSoftwareRenderer(renderer: string): boolean {
  return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(renderer);
}

/**
 * PowerVR-Grafik (Pixel 10): Beim Lesen der Schattenkarte stürzt der Grafiktreiber ab, der WebGL-Kontext geht verloren
 * und die 3D-Ansicht bleibt weiß (three.js #34311). Dort zeichnet 3D deshalb ohne Schatten.
 */
export function shadowsCrash(renderer: string): boolean {
  return /powervr/i.test(renderer);
}

/** Hülle einer Figur im 3D-Brett: Zylinder um die Mitte (Feldbreite = 1). */
export interface HitShape {
  radius: number;
  height: number;
}

/**
 * Hülle aus den Punkten einer Figur (Abstand `r` von der Mitte, Höhe `y`), etwas größer als die Figur, weil sie sich in
 * Ruhe bewegt (#2218). Nur eine Vorauswahl: Den genauen Treffer entscheidet das Modell.
 */
export function hitShape(points: readonly { r: number; y: number }[]): HitShape {
  let radius = 0.3;
  let height = 0.3;
  for (const p of points) {
    radius = Math.max(radius, p.r);
    height = Math.max(height, p.y);
  }
  return { radius: Math.min(0.9, radius * 1.15), height: height * 1.12 };
}
