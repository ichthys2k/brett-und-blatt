/**
 * Regeln von Sechser-Schach: Zugweise wie in der Vorlage (Glinski-Vektoren auf dem Sternbrett), Punkte,
 * Ausscheiden und Spielende wie beim Vierer-Schach. Alle Funktionen sind rein, der Spielstand ist reines JSON.
 */
import type { Actor, GameEvent, MoveResult, Options, Result, SeatId } from '@brett-und-blatt/engine';
import {
  CELLS,
  DIAG_RAYS,
  KING_TARGETS,
  KNIGHT_TARGETS,
  ORTHO_RAYS,
  PAWN_CAPTURES,
  PAWN_FORWARD,
  PAWN_SOURCES,
  SEATS,
  cellAt,
  isPromotionCell,
  rot60,
} from './board';

export type PieceType = 'K' | 'Q' | 'R' | 'B' | 'N' | 'P';

export interface Piece {
  /** Platz, dem die Figur gehört. */
  s: SeatId;
  t: PieceType;
  /** Schon gezogen (für den Doppelschritt). */
  m?: boolean;
  /** Umgewandelte Dame: zählt beim Schlagen nur 1 Punkt. */
  pr?: boolean;
}

export type Board = (Piece | null)[];

export type OutReason = 'mate' | 'stalemate' | 'king' | 'resign' | 'time';
export type EndReason = 'last' | 'team' | 'rounds' | 'quiet' | 'resign' | 'time';

export interface SixChessState {
  mode: 'ffa' | 'teams';
  /** Rundengrenze, 0 = ohne. */
  roundLimit: number;
  board: Board;
  turn: SeatId;
  round: number;
  /** Zahl der gemachten Züge. */
  ply: number;
  /** Warum ein Platz ausgeschieden ist (null: noch dabei). */
  out: (OutReason | null)[];
  scores: number[];
  /** Zugnummer des letzten Zugs je Platz – entscheidet, wer für ein Matt die Punkte bekommt. */
  lastMoved: number[];
  /** Runde, in der zuletzt geschlagen oder ein Bauer gezogen wurde. */
  progressRound: number;
  lastMove: { f: number; to: number; s: SeatId } | null;
  winners: SeatId[] | null;
  end: EndReason | null;
}

export type SixChessMove =
  | { t: 'm'; f: number; to: number }
  /** Aufgeben: jederzeit, auch ohne am Zug zu sein. Steht nicht in `legalMoves`. */
  | { t: 'resign'; p: SeatId; time?: true };

export const COLOR_NAMES = ['Rot', 'Blau', 'Grün', 'Gelb', 'Lila', 'Türkis'] as const;
export const PIECE_NAMES: Record<PieceType, string> = { K: 'König', Q: 'Dame', R: 'Turm', B: 'Läufer', N: 'Springer', P: 'Bauer' };

/** Punkte fürs Schlagen. */
export const CAPTURE_POINTS: Record<PieceType, number> = { P: 1, N: 3, B: 5, R: 5, Q: 9, K: 20 };
export const MATE_POINTS = 20;
/** Ohne Rundengrenze: so viele Runden ohne Schlagen und Bauernzug beenden die Partie. */
export const QUIET_ROUNDS = 50;
/** Ohne Rundengrenze: spätestens nach so vielen Runden ist Schluss. */
export const MAX_ROUNDS = 200;

const BACK_RANK: readonly PieceType[] = ['R', 'N', 'B', 'Q', 'K', 'B', 'N', 'R'];

export const captureValue = (p: Piece): number => (p.pr ? 1 : CAPTURE_POINTS[p.t]);

/** Team 0: Rot, Grün, Lila – Team 1: Blau, Gelb, Türkis. */
export const teamOf = (seat: SeatId): number => seat % 2;

export const allied = (mode: SixChessState['mode'], a: SeatId, b: SeatId): boolean => a === b || (mode === 'teams' && teamOf(a) === teamOf(b));

export function initialBoard(): Board {
  const board: Board = CELLS.map(() => null);
  for (let s = 0; s < SEATS; s++)
    for (let i = 0; i < 8; i++) {
      const k = i - 2;
      board[cellAt(...rot60(k, 8 - k, s))] = { s, t: BACK_RANK[i]! };
      board[cellAt(...rot60(k, 7 - k, s))] = { s, t: 'P' };
    }
  return board;
}

export function setup(_seats: number, options: Options): SixChessState {
  return {
    mode: options.mode === 'teams' ? 'teams' : 'ffa',
    roundLimit: options.roundLimit === 'unlimited' ? 0 : Number(options.roundLimit) || 30,
    board: initialBoard(),
    turn: 0,
    round: 1,
    ply: 0,
    out: Array<OutReason | null>(SEATS).fill(null),
    scores: Array<number>(SEATS).fill(0),
    lastMoved: Array<number>(SEATS).fill(0),
    progressRound: 1,
    lastMove: null,
    winners: null,
    end: null,
  };
}

/** Wer `seat` angreifen darf (alle außer dem eigenen Team). */
export function hostileTo(mode: SixChessState['mode'], seat: SeatId): boolean[] {
  return Array.from({ length: SEATS }, (_, s) => !allied(mode, seat, s));
}

/** Alle Felder, die eine Figur erreichen kann, ohne auf das eigene Schach zu achten. */
export function pseudoTargets(board: Board, from: number, mode: SixChessState['mode'], out: number[] = []): number[] {
  const piece = board[from]!;
  const me = piece.s;
  const free = (j: number) => {
    const t = board[j];
    return !t || !allied(mode, me, t.s);
  };
  const slide = (rays: number[][]) => {
    for (const ray of rays)
      for (const j of ray) {
        const t = board[j];
        if (!t) out.push(j);
        else {
          if (!allied(mode, me, t.s)) out.push(j);
          break;
        }
      }
  };
  switch (piece.t) {
    case 'R':
      slide(ORTHO_RAYS[from]!);
      break;
    case 'B':
      slide(DIAG_RAYS[from]!);
      break;
    case 'Q':
      slide(ORTHO_RAYS[from]!);
      slide(DIAG_RAYS[from]!);
      break;
    case 'K':
      for (const j of KING_TARGETS[from]!) if (free(j)) out.push(j);
      break;
    case 'N':
      for (const j of KNIGHT_TARGETS[from]!) if (free(j)) out.push(j);
      break;
    case 'P': {
      const one = PAWN_FORWARD[me]![from]!;
      if (one >= 0 && !board[one]) {
        out.push(one);
        const c = CELLS[from]!;
        if (!piece.m && c.arm === me && c.row === 2) {
          const two = PAWN_FORWARD[me]![one]!;
          if (two >= 0 && !board[two]) out.push(two);
        }
      }
      for (const j of PAWN_CAPTURES[me]![from]!) {
        const t = board[j];
        if (t && !allied(mode, me, t.s)) out.push(j);
      }
      break;
    }
  }
  return out;
}

const SLIDE_VALUE: Record<PieceType, number> = { P: 1, N: 3, B: 5, R: 5, Q: 9, K: 40 };

/**
 * Wert der billigsten Figur, die `sq` angreift und deren Besitzer in `by` steht – `Infinity`, wenn keine.
 * Rechnet vom Zielfeld rückwärts; alle Zugweisen sind punktsymmetrisch (Bauern über `PAWN_SOURCES`).
 * Mit `any` reicht der erste Fund.
 */
export function cheapestAttacker(board: Board, sq: number, by: readonly boolean[], any = false): number {
  let best = Infinity;
  for (let s = 0; s < SEATS; s++) {
    if (!by[s]) continue;
    for (const j of PAWN_SOURCES[s]![sq]!) {
      const p = board[j];
      if (p && p.s === s && p.t === 'P') return 1;
    }
  }
  for (const j of KNIGHT_TARGETS[sq]!) {
    const p = board[j];
    if (p && p.t === 'N' && by[p.s]) {
      if (any) return 3;
      best = 3;
      break;
    }
  }
  for (const [rays, slider] of [[DIAG_RAYS[sq]!, 'B'], [ORTHO_RAYS[sq]!, 'R']] as const) {
    for (const ray of rays) {
      for (let n = 0; n < ray.length; n++) {
        const p = board[ray[n]!];
        if (!p) continue;
        if (by[p.s] && (p.t === slider || p.t === 'Q' || (n === 0 && p.t === 'K'))) {
          if (any) return SLIDE_VALUE[p.t];
          best = Math.min(best, SLIDE_VALUE[p.t]);
        }
        break;
      }
    }
  }
  return best;
}

export const isAttacked = (board: Board, sq: number, by: readonly boolean[]): boolean => cheapestAttacker(board, sq, by, true) !== Infinity;

export const findKing = (board: Board, seat: SeatId): number => board.findIndex((p) => p !== null && p.s === seat && p.t === 'K');

/** Steht der König von `seat` im Schach? */
export function inCheck(state: Pick<SixChessState, 'board' | 'mode'>, seat: SeatId): boolean {
  const king = findKing(state.board, seat);
  return king >= 0 && isAttacked(state.board, king, hostileTo(state.mode, seat));
}

/**
 * Erlaubte Züge eines Platzes (der eigene König darf danach nicht angegriffen sein). Wird ein König geschlagen,
 * verschwinden alle Figuren dieser Farbe – sie zählen deshalb nicht mehr als Angreifer. Mit `firstOnly`
 * genügt der erste Fund (Matt- und Patt-Prüfung).
 */
export function movesFor(board: Board, seat: SeatId, mode: SixChessState['mode'], firstOnly = false): { f: number; to: number }[] {
  const scratch = board.slice();
  const hostile = hostileTo(mode, seat);
  const king = findKing(board, seat);
  const moves: { f: number; to: number }[] = [];
  const targets: number[] = [];
  for (let f = 0; f < scratch.length; f++) {
    const piece = scratch[f];
    if (!piece || piece.s !== seat) continue;
    targets.length = 0;
    pseudoTargets(scratch, f, mode, targets);
    for (const to of targets) {
      const victim = scratch[to]!;
      scratch[to] = piece;
      scratch[f] = null;
      const kingSq = piece.t === 'K' ? to : king;
      let safe = true;
      if (kingSq >= 0) {
        if (victim?.t === 'K') {
          hostile[victim.s] = false;
          // Auch die übrigen Figuren der geschlagenen Farbe stehen nicht mehr im Weg.
          const rest = scratch.map((p) => (p && p.s === victim.s ? null : p));
          safe = !isAttacked(rest, kingSq, hostile);
          hostile[victim.s] = true;
        } else safe = !isAttacked(scratch, kingSq, hostile);
      }
      scratch[f] = piece;
      scratch[to] = victim;
      if (safe) {
        moves.push({ f, to });
        if (firstOnly) return moves;
      }
    }
  }
  return moves;
}

export const isAlive = (state: SixChessState, seat: SeatId): boolean => !state.out[seat];

export function currentPlayers(state: SixChessState): Actor[] {
  return state.winners ? [] : [state.turn];
}

export function legalMoves(state: SixChessState, actor: Actor): SixChessMove[] {
  if (state.winners || actor !== state.turn) return [];
  return movesFor(state.board, state.turn, state.mode).map((m) => ({ t: 'm' as const, f: m.f, to: m.to }));
}

function finish(s: SixChessState, winners: SeatId[], end: EndReason): void {
  s.winners = winners;
  s.end = end;
}

const SEAT_LIST = Array.from({ length: SEATS }, (_, i) => i);
const gaveUp = (s: SixChessState, seat: SeatId) => s.out[seat] === 'resign' || s.out[seat] === 'time';
const teamSeats = (s: SixChessState, team: number) => SEAT_LIST.filter((seat) => teamOf(seat) === team && !gaveUp(s, seat));

/** Ende durch Rundengrenze oder lange Ruhe: Punkte entscheiden. */
function finishByPoints(s: SixChessState, end: 'rounds' | 'quiet'): void {
  if (s.mode === 'teams') {
    const sum = [0, 1].map((t) => SEAT_LIST.filter((seat) => teamOf(seat) === t).reduce((n, seat) => n + s.scores[seat]!, 0));
    finish(s, sum[0] === sum[1] ? [] : teamSeats(s, sum[0]! > sum[1]! ? 0 : 1), end);
    return;
  }
  const alive = SEAT_LIST.filter((seat) => !s.out[seat]);
  const best = Math.max(...alive.map((seat) => s.scores[seat]!));
  finish(s, alive.filter((seat) => s.scores[seat] === best), end);
}

/** Nimmt eine Farbe aus dem Spiel: Ihre Figuren verschwinden vom Brett. */
function eliminate(s: SixChessState, seat: SeatId, reason: OutReason, events: GameEvent[]): void {
  s.out[seat] = reason;
  s.board = s.board.map((p) => (p && p.s === seat ? null : p));
  events.push({ type: 'out', seat, reason });
  if (s.mode === 'teams') {
    const team = teamOf(seat);
    if (SEAT_LIST.every((other) => teamOf(other) !== team || s.out[other])) finish(s, teamSeats(s, 1 - team), 'team');
  } else {
    const alive = SEAT_LIST.filter((other) => !s.out[other]);
    if (alive.length <= 1) finish(s, alive, 'last');
  }
}

/** Gibt den Zug an die nächste Farbe weiter und prüft die Grenzen. */
function passTurn(s: SixChessState): void {
  for (let n = 1; n <= SEATS; n++) {
    const next = (s.turn + n) % SEATS;
    if (s.out[next]) continue;
    if (next <= s.turn) {
      if (s.roundLimit && s.round >= s.roundLimit) return finishByPoints(s, 'rounds');
      if (!s.roundLimit && s.round >= MAX_ROUNDS) return finishByPoints(s, 'rounds');
      if (!s.roundLimit && s.round - s.progressRound >= QUIET_ROUNDS) return finishByPoints(s, 'quiet');
      s.round++;
    }
    s.turn = next;
    return;
  }
}

/**
 * Matt und Patt werden erst festgestellt, wenn die Farbe am Zug ist. Matt: 20 Punkte für die Farbe, die Schach gibt
 * (bei mehreren die zuletzt gezogene). Patt: 20 Punkte für die pattgesetzte Farbe selbst.
 */
function settle(s: SixChessState, events: GameEvent[]): void {
  while (!s.winners) {
    const seat = s.turn;
    if (!s.out[seat]) {
      if (movesFor(s.board, seat, s.mode, true).length > 0) return;
      const king = findKing(s.board, seat);
      const hostile = hostileTo(s.mode, seat);
      const checkers = SEAT_LIST.filter(
        (other) => hostile[other] && king >= 0 && isAttacked(s.board, king, SEAT_LIST.map((x) => x === other)),
      );
      if (checkers.length) {
        const giver = checkers.reduce((a, b) => (s.lastMoved[b]! > s.lastMoved[a]! ? b : a));
        s.scores[giver]! += MATE_POINTS;
        eliminate(s, seat, 'mate', events);
      } else {
        s.scores[seat]! += MATE_POINTS;
        eliminate(s, seat, 'stalemate', events);
      }
      if (s.winners) return;
    }
    passTurn(s);
  }
}

const copy = (s: SixChessState): SixChessState => ({
  ...s,
  board: s.board.slice(),
  out: s.out.slice(),
  scores: s.scores.slice(),
  lastMoved: s.lastMoved.slice(),
});

/** Aufgeben (oder abgelaufene Schachuhr): nur diese Farbe scheidet aus, im Teammodus verliert das ganze Team. */
export function resignMove(state: SixChessState, seat: SeatId, reason: 'resign' | 'time' = 'resign'): SixChessMove | null {
  if (state.winners || seat < 0 || seat >= SEATS || state.out[seat]) return null;
  return reason === 'time' ? { t: 'resign', p: seat, time: true } : { t: 'resign', p: seat };
}

export function applyMove(state: SixChessState, actor: Actor, move: SixChessMove): MoveResult<SixChessState> {
  const next = copy(state);
  const events: GameEvent[] = [];
  if (move.t === 'resign') {
    if (actor !== move.p || !resignMove(state, move.p)) throw new Error('Aufgeben ist nicht möglich.');
    const reason = move.time ? 'time' : 'resign';
    events.push({ type: move.time ? 'timedOut' : 'resigned', seat: move.p });
    if (next.mode === 'teams') {
      next.out[move.p] = reason;
      next.board = next.board.map((p) => (p && p.s === move.p ? null : p));
      finish(next, teamSeats(next, 1 - teamOf(move.p)), reason);
    } else {
      eliminate(next, move.p, reason, events);
      if (!next.winners) {
        if (move.p === next.turn) passTurn(next);
        settle(next, events);
      }
    }
  } else {
    if (state.winners || actor !== state.turn) throw new Error('Du bist nicht am Zug.');
    const piece = state.board[move.f];
    const allowed =
      piece?.s === actor && movesFor(state.board, actor, state.mode).some((m) => m.f === move.f && m.to === move.to);
    if (!piece || !allowed) throw new Error('Dieser Zug ist nicht erlaubt.');
    const victim = state.board[move.to];
    const promote = piece.t === 'P' && isPromotionCell(piece.s, move.to);
    next.board[move.f] = null;
    next.board[move.to] = promote ? { s: piece.s, t: 'Q', m: true, pr: true } : { ...piece, m: true };
    next.ply++;
    next.lastMoved[actor] = next.ply;
    next.lastMove = { f: move.f, to: move.to, s: actor };
    if (victim || piece.t === 'P') next.progressRound = next.round;
    events.push({ type: 'moved', seat: actor, from: move.f, to: move.to, captured: victim?.t ?? null, promoted: promote });
    if (victim) {
      next.scores[actor]! += captureValue(victim);
      if (victim.t === 'K') eliminate(next, victim.s, 'king', events);
    }
    if (!next.winners) {
      passTurn(next);
      settle(next, events);
    }
  }
  if (next.winners) events.push({ type: 'over', winners: next.winners });
  return { state: next, events };
}

export function result(state: SixChessState): Result | null {
  if (!state.winners) return null;
  if (state.winners.length === 0) return { kind: 'draw', reason: state.end ?? undefined };
  return { kind: 'win', winners: state.winners, reason: state.end ?? undefined };
}
