/**
 * Bot „Leiterwirt“: rechnet mit dem Auslage-Kern, wie viele Karten bis zur Stufe fehlen.
 *
 * - leicht: legt aus und an, wenn es geht, nimmt selten die Ablage, wirft eher zufällig ab
 * - mittel: nimmt die Ablage nur, wenn sie näher an die Stufe bringt, behält Joker, wirft
 *   Aussetzen sofort gegen den Führenden ab
 * - schwer: wie mittel, füttert aber niemanden mit Karten, die an ausgelegte Gruppen passen
 */
import type { BotDefinition, BotLevel, Rng, SeatId } from '@brett-und-blatt/engine';
import { cardKey, isJoker, isNatural, isSkip, penaltyOf } from './cards';
import { analyzeStage, hitEnds, type Meld } from './melds';
import { currentStage, legalMoves, openStages, sampleHidden, type TenStagesMove, type TenStagesState, type TenStagesView } from './rules';

type Discard = Extract<TenStagesMove, { type: 'discard' }>;

function without(hand: readonly number[], card: number): number[] {
  const i = hand.indexOf(card);
  return i < 0 ? [...hand] : [...hand.slice(0, i), ...hand.slice(i + 1)];
}

const hittable = (melds: readonly Meld[], card: number) => melds.some((m) => hitEnds(m, card).length > 0);

/** Kleiner ist besser: fehlende Karten zur Stufe bzw. (nach dem Auslegen) Karten, die nirgends passen. */
function handValue(state: TenStagesState, seat: SeatId, hand: readonly number[]): number {
  const p = state.players[seat]!;
  if (p.laid) return hand.filter((id) => !hittable(state.melds, id)).reduce((s, id) => s + 1 + penaltyOf(id) / 100, 0);
  const stage = currentStage(state, p);
  if (stage === null) return 0;
  const a = analyzeStage(hand, state.ladder[stage]!);
  return a.missing * 10 - a.used.length * 0.1;
}

/** Bester Wert, wenn aus `hand` noch eine Karte abgeworfen wird. */
function bestAfterDiscard(state: TenStagesState, seat: SeatId, hand: readonly number[]): number {
  let best = Infinity;
  const seen = new Set<string>();
  for (const card of hand) {
    if (seen.has(cardKey(card))) continue;
    seen.add(cardKey(card));
    best = Math.min(best, handValue(state, seat, without(hand, card)));
  }
  return best === Infinity ? handValue(state, seat, hand) : best;
}

/** Wen ein Aussetzen am meisten bremst: am weitesten oben, dann mit den wenigsten Karten. */
function skipVictim(state: TenStagesState, targets: SeatId[]): SeatId {
  return [...targets].sort(
    (a, b) =>
      state.players[b]!.cleared.length - state.players[a]!.cleared.length ||
      Number(state.players[b]!.laid) - Number(state.players[a]!.laid) ||
      state.players[a]!.hand.length - state.players[b]!.hand.length ||
      a - b,
  )[0]!;
}

function chooseDiscard(state: TenStagesState, seat: SeatId, moves: Discard[], level: BotLevel, rng: Rng): Discard {
  const p = state.players[seat]!;
  const skips = moves.filter((m) => isSkip(m.card));
  if (skips.length && level !== 'easy') {
    const targeted = skips.filter((m) => m.target !== undefined);
    if (!targeted.length) return skips[0]!;
    const victim = skipVictim(
      state,
      targeted.map((m) => m.target!),
    );
    return targeted.find((m) => m.target === victim)!;
  }
  const plain = moves.filter((m) => !isSkip(m.card));
  if (level === 'easy' && rng.chance(0.4)) {
    const pool = plain.filter((m) => !isJoker(m.card));
    return rng.pick(pool.length ? pool : moves);
  }
  const othersLaid = state.players.some((q, s) => s !== seat && q.laid);
  const base = p.laid ? null : (() => {
    const stage = currentStage(state, p);
    return stage === null ? null : analyzeStage(p.hand, state.ladder[stage]!);
  })();
  let best: Discard | null = null;
  let bestScore = Infinity;
  for (const m of plain.length ? plain : moves) {
    let score = handValue(state, seat, without(p.hand, m.card)) * 100;
    if (isJoker(m.card)) score += 500;
    if (base && base.used.includes(m.card)) score += 20;
    score -= penaltyOf(m.card) / 5;
    // Schwer: keine Karte abwerfen, die ein anderer, der schon ausgelegt hat, anlegen könnte.
    if (level === 'hard' && othersLaid && isNatural(m.card) && hittable(state.melds, m.card)) score += 60;
    if (score < bestScore) {
      bestScore = score;
      best = m;
    }
  }
  return best ?? moves[0]!;
}

function chooseMove(view: TenStagesView, seat: SeatId, level: BotLevel, rng: Rng): TenStagesMove {
  const state = sampleHidden(view, seat, rng);
  const moves = legalMoves(state, seat);
  if (moves.length === 1) return moves[0]!;
  const p = state.players[seat]!;

  if (state.phase === 'handEnd') return { type: 'ready' };

  if (state.step === 'choose') {
    const options = openStages(state, p);
    if (level === 'easy') return { type: 'choose', stage: rng.pick(options) };
    let best = options[0]!;
    let bestMissing = Infinity;
    for (const stage of options) {
      const missing = analyzeStage(p.hand, state.ladder[stage]!).missing;
      // Bei Gleichstand die schwerere Stufe – die leichten bleiben für schlechte Hände.
      if (missing <= bestMissing) {
        bestMissing = missing;
        best = stage;
      }
    }
    return { type: 'choose', stage: best };
  }

  if (state.step === 'draw') {
    const now = bestAfterDiscard(state, seat, p.hand);
    const tryTake = (card: number | null) => card !== null && bestAfterDiscard(state, seat, [...p.hand, card]) < now - 0.05;
    if (moves.some((m) => m.type === 'draw' && m.from === 'saved') && tryTake(p.saved)) return { type: 'draw', from: 'saved' };
    const top = state.discard[state.discard.length - 1] ?? null;
    if (moves.some((m) => m.type === 'draw' && m.from === 'discard') && tryTake(top)) {
      if (level !== 'easy' || rng.chance(0.4)) return { type: 'draw', from: 'discard' };
    }
    return { type: 'draw', from: 'deck' };
  }

  const lay = moves.find((m) => m.type === 'lay');
  if (lay) return lay;
  const hits = moves.filter((m) => m.type === 'hit');
  if (hits.length) {
    if (level === 'easy') return rng.pick(hits);
    // Echte Karten zuerst; Joker erst, wenn danach nur noch eine Karte zum Abwerfen bleibt.
    const natural = hits.find((m) => isNatural(m.card));
    if (natural) return natural;
    const nonJokers = p.hand.filter((id) => !isJoker(id)).length;
    if (nonJokers <= 1 || p.hand.every(isJoker)) return hits[0]!;
  }
  const discards = moves.filter((m): m is Discard => m.type === 'discard');
  return chooseDiscard(state, seat, discards, level, rng);
}

export const tenStagesBot: BotDefinition<TenStagesState, TenStagesMove, TenStagesView> = {
  id: 'ten-stages',
  name: 'Leiterwirt',
  levels: ['easy', 'medium', 'hard'],
  chooseMove: ({ view, seat, level, rng }) => chooseMove(view, seat, level, rng),
};
