/**
 * Sandbox: eine selbst aufgebaute Ausgangsstellung für Vierer-Schach.
 *
 * Die Stellung reist als kurzer Text in der verborgenen Option `position`:
 * ein Zeichen für die Farbe am Zug (`r`, `b`, `y`, `g`), dann für jedes der 160 Felder des Kreuzes
 * (Zeile für Zeile von oben links, die 3×3-Ecken fehlen) zwei Zeichen: `..` für leer, sonst
 * Farbe (`r b y g`, `x` = graue, tote Figur) und Figur (`K Q R B N P`).
 *
 * Wer einen König hat, spielt mit; Figuren ohne König bleiben als graue Hindernisse stehen
 * (die Farbe ist dann „nicht dabei“). Rochaderechte gelten, wo König und Turm noch auf ihren
 * Ausgangsfeldern stehen; En passant gibt es zu Beginn nicht.
 */
import {
  COLOR_NAMES,
  COLORS,
  PROMOTION_RANK,
  SIZE,
  TEAM_OF,
  idx,
  legalMoves,
  newGame,
  onBoard,
  positionKey,
  relRank,
  type Color,
  type FourChessState,
  type GameMode,
  type Piece,
  type PieceType,
  type PromotionRule,
} from './legacy/engine';

const TYPES = 'KQRBNP';

/** Die Felder des Kreuzes in fester Reihenfolge (Zeile für Zeile). */
export const POSITION_SQUARES: number[] = (() => {
  const out: number[] = [];
  for (let r = 0; r < SIZE; r++) for (let c = 0; c < SIZE; c++) if (onBoard(r, c)) out.push(idx(r, c));
  return out;
})();

/** Muster für die Optionsprüfung: Farbe am Zug und 160 Felder. */
export const POSITION_PATTERN = `[rbyg](?:\\.\\.|[rbygx][KQRBNP]){${POSITION_SQUARES.length}}`;

/** Brett und Zugrecht als Text. */
export function encodePosition(board: (Piece | null)[], turn: Color): string {
  let text: string = turn;
  for (const i of POSITION_SQUARES) {
    const p = board[i];
    text += p ? (p.d ? 'x' : p.c) + p.t : '..';
  }
  return text;
}

/** Liest den Text zurück; wirft einen Fehler, wenn er nicht dazu passt. */
export function decodePosition(code: string): { board: (Piece | null)[]; turn: Color } {
  if (!new RegExp(`^${POSITION_PATTERN}$`).test(code)) throw new Error('Die Stellung ist unleserlich.');
  const board: (Piece | null)[] = new Array(SIZE * SIZE).fill(null);
  POSITION_SQUARES.forEach((sq, k) => {
    const c = code[1 + 2 * k] as string;
    const t = code[2 + 2 * k] as string;
    if (c === '.') return;
    board[sq] = c === 'x' ? { c: 'r', t: t as PieceType, d: true } : { c: c as Color, t: t as PieceType };
  });
  return { board, turn: code[0] as Color };
}

/** Die Farben mit genau einem lebenden König – nur sie spielen mit. */
export function playingColors(board: (Piece | null)[]): Color[] {
  return COLORS.filter((c) => board.some((p) => p && !p.d && p.c === c && p.t === 'K'));
}

/**
 * Baut den Spielstand aus einer selbst aufgebauten Stellung und prüft sie.
 * Ein toter Stein behält die Farbe, die er beim Aufbau hatte, nicht – er ist grau und gehört niemandem.
 */
export function stateFromPosition(code: string, mode: GameMode = 'ffa', promo: PromotionRule = 'any'): FourChessState {
  const { board, turn } = decodePosition(code);
  const kings = new Map<Color, number>();
  for (const p of board) if (p && !p.d && p.t === 'K') kings.set(p.c, (kings.get(p.c) ?? 0) + 1);
  for (const [color, n] of kings) if (n > 1) throw new Error(`${COLOR_NAMES[color]} hat ${n} Könige – erlaubt ist einer.`);

  const playing = playingColors(board);
  const absent = COLORS.filter((c) => !playing.includes(c));
  if (mode === 'teams') {
    if (!playing.some((c) => TEAM_OF[c] === 0) || !playing.some((c) => TEAM_OF[c] === 1)) throw new Error('Im Teamspiel braucht jedes Team mindestens einen König.');
  } else if (playing.length < 2) {
    throw new Error('Es braucht mindestens zwei Könige.');
  }
  if (!playing.includes(turn)) throw new Error(`${COLOR_NAMES[turn]} hat keinen König und kann nicht am Zug sein.`);

  const promoRank = PROMOTION_RANK[mode];
  board.forEach((p, i) => {
    if (p && !p.d && p.t === 'P' && relRank(p.c, i) >= promoRank) throw new Error(`Ein Bauer von ${COLOR_NAMES[p.c]} steht schon auf oder hinter der Umwandlungsreihe.`);
  });

  // Figuren von Farben ohne König bleiben als graue Hindernisse stehen.
  for (let i = 0; i < board.length; i++) {
    const p = board[i];
    if (p && !p.d && absent.includes(p.c)) board[i] = { c: p.c, t: p.t, d: true };
  }

  const state = newGame(mode, promo);
  const home = newGame(mode, promo);
  state.board = board;
  state.turn = turn;
  for (const c of COLORS) {
    state.active[c] = playing.includes(c);
    if (!playing.includes(c)) state.out[c] = 'absent';
    // Rochade, solange König und Turm auf ihren Ausgangsfeldern stehen.
    const kingHome = home.board.findIndex((p) => p?.c === c && p.t === 'K');
    const kingThere = board[kingHome];
    state.castle[c] =
      playing.includes(c) && kingThere && !kingThere.d && kingThere.c === c && kingThere.t === 'K'
        ? (home.castle[c] ?? []).filter((sq) => {
            const rook = board[sq];
            return rook && !rook.d && rook.c === c && rook.t === 'R';
          })
        : [];
  }
  state.seen = { [positionKey(state)]: 1 };
  if (legalMoves(state, turn).length === 0) throw new Error(`${COLOR_NAMES[turn]} hat in dieser Stellung keinen erlaubten Zug.`);
  state.start = code;
  return state;
}

/** Prüft eine Stellung und gibt die Fehlermeldung zurück – oder null, wenn alles passt. */
export function validatePosition(code: string, mode: GameMode = 'ffa', promo: PromotionRule = 'any'): string | null {
  try {
    stateFromPosition(code, mode, promo);
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : 'Ungültige Stellung.';
  }
}
