/**
 * Der Computergegner von Sechser-Schach: Faustregeln (Material, hängende Figuren, Schach und Matt, Entwicklung)
 * und auf „mittel“ und „schwer“ eine flache Vorausschau über eine Runde, bei der jeder Gegner seinen
 * lohnendsten Schlag macht. Gerechnet wird auf einer einzigen Brettkopie mit Zurücknehmen.
 */
import { stateFor, type BotContext, type BotDefinition, type SeatId } from '@brett-und-blatt/engine';
import { DISTANCE, PAWN_FORWARD, SEATS, isPromotionCell } from './board';
import {
  allied,
  captureValue,
  cheapestAttacker,
  findKing,
  hostileTo,
  isAttacked,
  movesFor,
  pseudoTargets,
  type Board,
  type Piece,
  type PieceType,
  type SixChessMove,
  type SixChessState,
} from './rules';

const VALUE: Record<PieceType, number> = { P: 1, N: 3, B: 4.5, R: 5, Q: 9, K: 30 };
const worth = (p: Piece) => (p.pr ? 8 : VALUE[p.t]);

interface Context {
  board: Board;
  mode: SixChessState['mode'];
  alive: boolean[];
  me: SeatId;
}

type Undo = [number, Piece | null][];

/** Zug auf der Brettkopie ausführen; Rückgabe: was wiederherzustellen ist. */
function play(c: Context, f: number, to: number): Undo {
  const piece = c.board[f]!;
  const victim = c.board[to]!;
  const undo: Undo = [[f, piece], [to, victim]];
  c.board[f] = null;
  c.board[to] = piece.t === 'P' && isPromotionCell(piece.s, to) ? { s: piece.s, t: 'Q', m: true, pr: true } : piece;
  if (victim?.t === 'K') {
    for (let i = 0; i < c.board.length; i++) {
      const p = c.board[i];
      if (p && p.s === victim.s) {
        undo.push([i, p]);
        c.board[i] = null;
      }
    }
  }
  return undo;
}

function revert(board: Board, undo: Undo): void {
  for (let i = undo.length - 1; i >= 0; i--) board[undo[i]![0]] = undo[i]![1];
}

/** Was eigene (und im Team befreundete) Figuren durch Angriffe verlieren könnten. */
function danger(c: Context): { worst: number; total: number } {
  const hostile = hostileTo(c.mode, c.me);
  const friends = hostile.map((h) => !h);
  let worst = 0;
  let total = 0;
  for (let i = 0; i < c.board.length; i++) {
    const p = c.board[i];
    if (!p || p.s !== c.me || p.t === 'K') continue;
    const threat = cheapestAttacker(c.board, i, hostile);
    if (threat === Infinity) continue;
    const loss = isAttacked(c.board, i, friends) ? Math.max(0, worth(p) - threat) : worth(p);
    total += loss;
    if (loss > worst) worst = loss;
  }
  return { worst, total };
}

/** Schnelle Bewertung eines Zugs für sich. */
function scoreMove(c: Context, f: number, to: number): number {
  const piece = c.board[f]!;
  const victim = c.board[to];
  let score = victim ? (victim.t === 'K' ? 30 : captureValue(victim) * 0.6 + worth(victim) * 0.5) : 0;
  const promote = piece.t === 'P' && isPromotionCell(piece.s, to);
  if (promote) score += 7;
  const undo = play(c, f, to);
  const { worst, total } = danger(c);
  score -= 0.95 * worst + 0.2 * (total - worst);
  // Schach und Matt gegen Gegner.
  for (let s = 0; s < SEATS; s++) {
    if (!c.alive[s] || allied(c.mode, c.me, s)) continue;
    const king = findKing(c.board, s);
    if (king < 0 || !isAttacked(c.board, king, hostileTo(c.mode, s))) continue;
    score += movesFor(c.board, s, c.mode, true).length === 0 ? 12 : 0.6;
  }
  revert(c.board, undo);
  // Entwicklung: zur Mitte, Bauern vor, König lieber zu Hause.
  if (piece.t === 'K') score -= 0.6;
  else {
    score += (DISTANCE[f]! - DISTANCE[to]!) * (piece.t === 'Q' ? 0.03 : 0.08);
    if (piece.t === 'P') score += PAWN_FORWARD[piece.s]![f] === to ? 0.1 : 0.2;
    if (!piece.m && (piece.t === 'N' || piece.t === 'B')) score += 0.25;
  }
  return score;
}

/** Die lohnendsten Schläge einer Farbe (Wert des Opfers, abzüglich des Angreifers, wenn das Feld gedeckt ist). */
function captures(c: Context, seat: SeatId, limit: number): { f: number; to: number; gain: number }[] {
  const out: { f: number; to: number; gain: number }[] = [];
  const targets: number[] = [];
  const hostile = hostileTo(c.mode, seat);
  for (let f = 0; f < c.board.length; f++) {
    const p = c.board[f];
    if (!p || p.s !== seat) continue;
    targets.length = 0;
    pseudoTargets(c.board, f, c.mode, targets);
    for (const to of targets) {
      const victim = c.board[to];
      if (!victim) continue;
      let gain = worth(victim);
      if (gain <= 0) continue;
      if (isAttacked(c.board, to, hostile)) gain -= worth(p);
      if (gain > 0.4) out.push({ f, to, gain });
    }
  }
  return out.sort((a, b) => b.gain - a.gain).slice(0, limit);
}

/** Stellung aus Sicht des Bots: Material der eigenen Seite gegen das der anderen, hängende Figuren. */
function evaluate(c: Context): number {
  let own = 0;
  let other = 0;
  let king = false;
  for (const p of c.board) {
    if (!p) continue;
    if (allied(c.mode, c.me, p.s)) {
      if (p.t !== 'K') own += worth(p);
      else if (p.s === c.me) king = true;
    } else if (p.t !== 'K') other += worth(p);
  }
  if (!king) return -1000;
  const { worst, total } = danger(c);
  return own - (c.mode === 'teams' ? 1 : 0.2) * other - 0.5 * worst - 0.15 * (total - worst);
}

/** Alle folgenden Gegner ziehen ihren besten Schlag, der erste den für den Bot schlimmsten seiner drei besten. */
function roundValue(c: Context, replies: number): number {
  const order: SeatId[] = [];
  for (let n = 1; n < SEATS; n++) {
    const s = (c.me + n) % SEATS;
    if (c.alive[s] && !allied(c.mode, c.me, s)) order.push(s);
  }
  const rest = (from: number): number => {
    const undos: Undo[] = [];
    for (let k = from; k < order.length; k++) {
      const [best] = captures(c, order[k]!, 1);
      if (best) undos.push(play(c, best.f, best.to));
    }
    const value = evaluate(c);
    for (let k = undos.length - 1; k >= 0; k--) revert(c.board, undos[k]!);
    return value;
  };
  const first = order[0];
  if (first === undefined) return evaluate(c);
  // Auch „nichts schlagen“ ist eine Antwort.
  let worst = rest(1);
  for (const reply of captures(c, first, replies)) {
    const undo = play(c, reply.f, reply.to);
    worst = Math.min(worst, rest(1));
    revert(c.board, undo);
  }
  return worst;
}

const WIDTH = { medium: { root: 8, replies: 2, noise: 0.8 }, hard: { root: 24, replies: 4, noise: 0.15 } } as const;

function chooseMove(ctx: BotContext<SixChessState, SixChessMove, SixChessState>): SixChessMove {
  const state = stateFor(ctx);
  const moves = movesFor(state.board, ctx.seat, state.mode);
  const c: Context = { board: state.board.slice(), mode: state.mode, alive: state.out.map((o) => !o), me: ctx.seat };
  const noise = ctx.level === 'easy' ? 3 : 0.3;
  const scored = moves
    .map((m) => ({ m, s: scoreMove(c, m.f, m.to) + ctx.rng.next() * noise }))
    .sort((a, b) => b.s - a.s);
  let best = scored[0]!.m;
  if (ctx.level === 'easy') {
    // Ab und zu irgendein brauchbarer Zug – aber keiner, der offensichtlich etwas verschenkt.
    if (ctx.rng.chance(0.35)) {
      const fine = scored.filter((x) => x.s >= -0.5);
      if (fine.length) best = ctx.rng.pick(fine).m;
    }
  } else {
    const width = WIDTH[ctx.level];
    let bestValue = -Infinity;
    for (const { m, s } of scored.slice(0, width.root)) {
      const victim = c.board[m.to];
      const points = victim ? captureValue(victim) : 0;
      const undo = play(c, m.f, m.to);
      const value = roundValue(c, width.replies) + 0.4 * points + 0.6 * s + ctx.rng.next() * width.noise;
      revert(c.board, undo);
      if (value > bestValue) {
        bestValue = value;
        best = m;
      }
    }
  }
  return { t: 'm', f: best.f, to: best.to };
}

export const sixChessBot: BotDefinition<SixChessState, SixChessMove> = {
  id: 'six-player-chess',
  name: 'Weitblick',
  levels: ['easy', 'medium', 'hard'],
  chooseMove,
};
