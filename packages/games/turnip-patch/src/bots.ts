import type { BotDefinition } from '@brett-und-blatt/engine';
import { DISC_STEPS, discPosition, openingsOf } from './board';
import {
  OUT,
  TURNIP,
  dangerFields,
  fallTarget,
  hillField,
  holesOpen,
  legalMoves,
  remainingCards,
  specialCard,
  targetOf,
  type TurnipMove,
  type TurnipState,
} from './rules';

/** Wahrscheinlichkeit, dass bis zum eigenen nächsten Zug mindestens eine Sonderkarte kommt. */
function specialChance(state: TurnipState): number {
  const special = specialCard(state.variant);
  const left = remainingCards(state);
  const pool = left.length > 0 ? left : remainingCards({ discard: [], variant: state.variant });
  const p = pool.filter((c) => c === special).length / pool.length;
  return 1 - (1 - p) ** state.seats;
}

/** Drehrübe: Wahrscheinlichkeit, dass ein Feld nach dem nächsten Drehen offen ist (1 … 11 Raststellen weiter). */
function openChance(state: TurnipState, field: number): number {
  const positions = openingsOf(field);
  if (positions.length === 0) return 0;
  const now = discPosition(state.turned);
  return positions.filter((p) => p !== now).length / (DISC_STEPS - 1);
}

/** Was ein Hase auf diesem Feld verliert, wenn er fällt. */
function lossAt(state: TurnipState, field: number): number {
  const to = fallTarget(state, field);
  return to === OUT ? field + 8 : field - to;
}

/** Wert der eigenen Hasen nach einem Zug, abzüglich der Gefahr. */
function valueOf(state: TurnipState, hares: number[]): number {
  const live = hares.filter((f) => f !== OUT);
  if (live.length === 0) return -1000;
  const danger = specialChance(state);
  let progress =
    state.goal === 'all'
      ? live.reduce((a, b) => a + b, 0)
      : Math.max(...live) * 2 + live.reduce((a, b) => a + b, 0) * 0.3;
  // Hasen im Spiel sind etwas wert (im Original fallen sie heraus).
  progress += live.length * (state.fall === 'out' ? 6 : 0);
  for (const field of live) {
    if (field === TURNIP) continue;
    const loss = lossAt(state, field);
    if (state.variant === 'turn') {
      progress -= danger * openChance(state, field) * loss * 1.4;
    } else if (field === hillField(state)) {
      progress -= danger * loss * 1.6;
    } else if (field === hillField(state, 1)) {
      progress -= danger * danger * loss * 0.6;
    }
  }
  return progress;
}

/**
 * Bot „Langohr“:
 * - leicht nimmt jedes zweite Mal irgendeinen Hasen, sonst wie mittel,
 * - mittel springt mit dem vordersten Hasen, aber nicht in ein offenes Loch oder auf den Erdhügel,
 * - schwer rechnet mit den Sonderkarten im Stapel und damit, welche Löcher sich beim nächsten
 *   Drehen öffnen können (bzw. wo der Maulwurf als Nächstes auftaucht).
 */
export const turnipBot: BotDefinition<TurnipState, TurnipMove> = {
  id: 'turnip-patch',
  name: 'Langohr',
  levels: ['easy', 'medium', 'hard'],
  chooseMove({ view, seat, level, rng }) {
    const moves = legalMoves(view, seat);
    const hops = moves.filter((m): m is Extract<TurnipMove, { type: 'hop' }> => m.type === 'hop');
    if (hops.length === 0) return moves[0]!;
    // Leicht: jeder zweite Zug ganz zufällig, sonst wie „mittel“.
    if (level === 'easy' && rng.next() < 0.5) return rng.pick(hops);

    const own = view.hares[seat]!;
    const danger = dangerFields(view);
    const open = holesOpen(view);
    let best = hops[0]!;
    let bestScore = -Infinity;
    for (const move of hops) {
      const target = targetOf(view, own[move.hare]!, view.card!);
      // Wer in ein offenes Loch springt, fällt sofort.
      const to = open.includes(target) ? fallTarget(view, target) : target;
      let score: number;
      if (level !== 'hard') {
        score = (to === TURNIP ? 100 : to) - (danger.includes(target) ? 50 : 0) + rng.next() * 0.1;
      } else {
        const after = own.map((f, h) => (h === move.hare ? to : f));
        score = (to === TURNIP && view.goal === 'first' ? 1000 : 0) + valueOf(view, after) + rng.next() * 0.01;
      }
      if (score > bestScore) {
        bestScore = score;
        best = move;
      }
    }
    return best;
  },
};
