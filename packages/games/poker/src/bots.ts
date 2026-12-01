import {
  BOT_LEVELS,
  cardRank,
  cardSuit,
  createDeck,
  type BotContext,
  type BotDefinition,
  type CardId,
  type Rng,
  type SeatId,
} from '@brett-und-blatt/engine';
import { cardCode, categoryOf, evaluateCodes } from './eval';
import { isLegal, legalMoves, raiseBounds, totalPot, type PokerMove, type PokerState, type PokerView } from './rules';

const ALL_CODES = createDeck().map(cardCode);

/** Bill-Chen-Starthandwert für 2 Hold'em-Karten (ca. -1 bis 20). */
export function chenScore(c1: CardId, c2: CardId): number {
  const r1Raw = cardRank(c1);
  const r2Raw = cardRank(c2);
  const r1 = r1Raw === 1 ? 14 : r1Raw;
  const r2 = r2Raw === 1 ? 14 : r2Raw;
  const high = Math.max(r1, r2);
  const low = Math.min(r1, r2);
  const suited = cardSuit(c1) === cardSuit(c2);

  let base = high === 14 ? 10 : high === 13 ? 8 : high === 12 ? 7 : high === 11 ? 6 : high / 2;
  if (high === low) {
    return Math.max(5, base * 2);
  }
  if (suited) base += 2;
  const gap = high - low - 1;
  if (gap === 1) base -= 1;
  else if (gap === 2) base -= 2;
  else if (gap === 3) base -= 4;
  else if (gap >= 4) base -= 5;
  if (gap <= 1 && high < 12) base += 1;
  return base;
}

/** Schnelle Chen-Schätzung direkt auf Karten-Codes. */
function chenFromCodes(a: number, b: number): number {
  const r1 = a >> 2;
  const r2 = b >> 2;
  const high = Math.max(r1, r2);
  const low = Math.min(r1, r2);
  let score = high === 14 ? 10 : high === 13 ? 8 : high === 12 ? 7 : high === 11 ? 6 : high * 0.5;
  if (high === low) return Math.max(5, score * 2);
  if ((a & 3) === (b & 3)) score += 2;
  const gap = high - low - 1;
  if (gap === 1) score -= 1;
  else if (gap === 2) score -= 2;
  else if (gap === 3) score -= 4;
  else if (gap >= 4) score -= 5;
  return score;
}

/**
 * Monte-Carlo-Gewinnchance der eigenen Hand gegen `opponents` aktive Gegner.
 * Bei `tightness > 0` erhalten Gegner bevorzugt stärkere Starthände (Range-Schätzung).
 */
function estimateEquity(
  holeCards: readonly CardId[],
  boardCards: readonly CardId[],
  opponents: number,
  samples: number,
  tightness: number,
  rng: Rng,
): number {
  if (holeCards.length < 2) return 0.5;
  if (opponents <= 0) return 1;

  const myCodes = holeCards.map(cardCode);
  const boardCodes = boardCards.map(cardCode);
  const used = new Set<number>([...myCodes, ...boardCodes]);
  const pool = ALL_CODES.filter((c) => !used.has(c));
  const missingBoard = Math.max(0, 5 - boardCodes.length);

  let equitySum = 0;
  for (let s = 0; s < samples; s++) {
    // Fisher-Yates nur für so viele Karten, wie wir in diesem Durchlauf brauchen.
    const needed = missingBoard + opponents * 2 + (tightness > 0 ? opponents * 2 : 0);
    const limit = Math.min(pool.length, needed);
    for (let i = 0; i < limit; i++) {
      const j = i + rng.int(pool.length - i);
      const tmp = pool[i]!;
      pool[i] = pool[j]!;
      pool[j] = tmp;
    }

    let pos = 0;
    const simBoard = [...boardCodes];
    for (let b = 0; b < missingBoard; b++) simBoard.push(pool[pos++]!);

    const myVal = evaluateCodes([...myCodes, ...simBoard]);
    let bestOpp = -1;
    let ties = 0;

    for (let o = 0; o < opponents; o++) {
      let c1 = pool[pos++]!;
      let c2 = pool[pos++]!;
      // Range-Filter: Wenn der Gegner erhöht hat, verwirft er schwache Starthände mit hoher Wahrscheinlichkeit.
      if (tightness > 0 && pos + 2 <= pool.length && chenFromCodes(c1, c2) < tightness && rng.chance(0.7)) {
        c1 = pool[pos++]!;
        c2 = pool[pos++]!;
      }
      const oppVal = evaluateCodes([c1, c2, ...simBoard]);
      if (oppVal > bestOpp) {
        bestOpp = oppVal;
      }
      if (oppVal === myVal) {
        ties += 1;
      }
    }

    if (myVal > bestOpp) equitySum += 1;
    else if (myVal === bestOpp) equitySum += 1 / (ties + 1);
  }

  return equitySum / samples;
}

/**
 * Stärke der eigenen Hand zwischen 0 und 1 (Märchenstammtisch, Marotten #1069 F3): vor dem Flop aus der Chen-Wertung
 * (7 ≈ Durchschnitt), danach aus der Gewinnchance im Verhältnis zum fairen Anteil gegen die aktiven Gegner.
 * Liest nur die Sicht des Platzes selbst; `null`, wenn der Platz keine Karten hält.
 */
export function handStrength(view: PokerView, seat: SeatId, rng: Rng): number | null {
  const me = view.seats[seat];
  if (!me || me.holeCards.length < 2 || !me.inHand || me.folded) return null;
  const clamp = (n: number) => Math.max(0, Math.min(1, n));
  if (view.board.length === 0) return clamp((chenScore(me.holeCards[0]!, me.holeCards[1]!) - 3) / 8);
  const opponents = view.seats.filter((s) => s.seat !== seat && s.inHand && !s.folded).length;
  const equity = estimateEquity(me.holeCards, view.board, opponents, 120, 0, rng);
  return clamp((equity * (opponents + 1)) / 2);
}

function chooseRaiseMove(view: PokerView, seat: SeatId, fractionOfPot: number): PokerMove | null {
  const bounds = raiseBounds(view, seat);
  if (!bounds.canRaise) return null;
  const me = view.seats[seat]!;
  const toCall = Math.max(0, view.currentBet - me.streetBet);
  const potNow = totalPot(view) + toCall;
  const rawTarget = view.currentBet + Math.max(view.bigBlind, Math.round(potNow * fractionOfPot));
  const target = Math.max(bounds.minTo, Math.min(bounds.maxTo, rawTarget));
  if (target >= bounds.maxByStack * 0.88 && bounds.maxTo >= bounds.maxByStack) {
    return { type: 'allIn' };
  }
  if (target >= bounds.maxByStack) {
    return bounds.maxTo >= bounds.maxByStack ? { type: 'allIn' } : null;
  }
  return view.currentBet === 0 ? { type: 'bet', amount: target } : { type: 'raise', to: target };
}

/**
 * Spielstil eines Bots (Märchenstammtisch, #1069): verschiebt die Entscheidungen des Pokerface, ohne die
 * Spielstärke zu ändern. `loose` > 0 geht öfter mit, `aggro` (−1 bis 1) erhöht lieber, `bluff` vervielfacht die
 * Bluffquote, `size` die Einsatzhöhe.
 */
export interface PokerStyle {
  loose: number;
  aggro: number;
  bluff: number;
  size: number;
}

export const NEUTRAL_STYLE: PokerStyle = { loose: 0, aggro: 0, bluff: 1, size: 1 };

function choosePokerMove(ctx: BotContext<PokerState, PokerMove, PokerView>, style: PokerStyle = NEUTRAL_STYLE): PokerMove {
  const { view, seat, level, rng } = ctx;
  const moves = legalMoves(view, seat);
  if (moves.length === 0) return { type: 'check' };
  if (moves.length === 1) return moves[0]!;

  const me = view.seats[seat];
  if (!me || me.holeCards.length < 2) return moves[0]!;

  const toCall = Math.max(0, view.currentBet - me.streetBet);
  const potNow = totalPot(view);
  const potOdds = toCall > 0 ? toCall / (potNow + toCall) : 0;
  const activeOpponents = view.seats.filter((s) => s.seat !== seat && s.inHand && !s.folded).length;
  const bbStack = me.chips / Math.max(1, view.bigBlind);
  const chen = chenScore(me.holeCards[0]!, me.holeCards[1]!);

  // Stufe „leicht“: einfache Schwellenwerte auf Starthand bzw. Handkategorie, wenig Positionsgefühl.
  if (level === 'easy') {
    const strength =
      view.street === 'preflop'
        ? Math.min(1, Math.max(0.1, (chen + 2) / 18))
        : 0.25 + categoryOf(evaluateCodes([...me.holeCards, ...view.board].map(cardCode))) * 0.12;

    if (toCall === 0) {
      if (strength > 0.62 - style.aggro * 0.08 && rng.chance(Math.min(0.95, 0.55 * (1 + style.aggro * 0.5)))) {
        const bet = chooseRaiseMove(view, seat, 0.5 * style.size);
        if (bet && isLegal(view, seat, bet)) return bet;
      }
      return { type: 'check' };
    }
    if (strength >= potOdds + 0.08 - style.loose || (toCall <= view.bigBlind && strength >= 0.32 - style.loose)) {
      if (strength > 0.78 - style.aggro * 0.08 && rng.chance(Math.min(0.95, 0.4 * (1 + style.aggro * 0.5)))) {
        const raise = chooseRaiseMove(view, seat, 0.5 * style.size);
        if (raise && isLegal(view, seat, raise)) return raise;
      }
      return me.chips > toCall ? { type: 'call' } : { type: 'allIn' };
    }
    return { type: 'fold' };
  }

  // Push-or-Fold im Turnier bei kleinem Stack (< 12 BB) vor dem Flop.
  if (view.street === 'preflop' && bbStack <= 12) {
    const pushThreshold = 5 + activeOpponents * 0.9 + (toCall > view.bigBlind ? 2 : 0) - style.aggro * 1.5 - style.loose * 10;
    if (chen >= pushThreshold) {
      const allInMove: PokerMove = { type: 'allIn' };
      if (isLegal(view, seat, allInMove)) return allInMove;
      const raise = chooseRaiseMove(view, seat, 1);
      if (raise && isLegal(view, seat, raise)) return raise;
      return me.chips > toCall ? { type: 'call' } : { type: 'allIn' };
    }
    if (toCall === 0) return { type: 'check' };
    if (toCall <= view.bigBlind * 0.5 && chen >= 4) {
      return me.chips > toCall ? { type: 'call' } : { type: 'allIn' };
    }
    return { type: 'fold' };
  }

  // Range-Enge der Gegner schätzen (Stufe „schwer“ nutzt Gegner-Statistiken und Aggression).
  let tightness = 0;
  if (level === 'hard') {
    if (view.currentBet > view.bigBlind) tightness = 6;
    if (view.raisesInStreet >= 2) tightness = 8.5;
    if (view.lastAggressor !== null) {
      const aggStats = view.stats[view.lastAggressor];
      if (aggStats && aggStats.handsSeen >= 3) {
        const vpip = aggStats.vpipCount / aggStats.handsSeen;
        if (vpip < 0.3) tightness += 1.5;
        else if (vpip > 0.65) tightness = Math.max(0, tightness - 2);
      }
    }
  }

  const samples = level === 'hard' ? 180 : 90;
  const equity = estimateEquity(me.holeCards, view.board, activeOpponents, samples, tightness, rng);

  // Positionsbonus: Späte Position (nahe am Button) erlaubt etwas weiteres Spiel.
  const seatCount = view.seats.length;
  const distFromButton = (seat - view.button + seatCount) % seatCount;
  const latePosition = distFromButton === 0 || distFromButton >= seatCount - 2;
  const posBonus = latePosition ? 0.04 : 0;
  const effectiveEquity = equity + posBonus;

  if (toCall === 0) {
    // Wert-Einsatz oder kontrollierter (Semi-)Bluff.
    const valueThreshold = 1 / (activeOpponents + 1) + 0.14;
    const bluffChance = Math.min(0.6, (level === 'hard' && latePosition && activeOpponents <= 2 ? 0.18 : 0.08) * style.bluff);
    if (effectiveEquity >= valueThreshold - style.aggro * 0.05 || rng.chance(bluffChance)) {
      const sizing = (effectiveEquity > 0.72 ? 0.75 : 0.5) * style.size;
      const bet = chooseRaiseMove(view, seat, sizing);
      if (bet && isLegal(view, seat, bet)) return bet;
    }
    return { type: 'check' };
  }

  // Gegen einen Einsatz: Erhöhen mit sehr starker Hand, Mitgehen wenn Equity >= Pot Odds.
  const raiseThreshold = Math.max(0.62, potOdds + 0.25) - style.aggro * 0.08;
  if (effectiveEquity >= raiseThreshold && rng.chance(Math.min(0.95, 0.75 * (1 + style.aggro * 0.3)))) {
    const sizing = (effectiveEquity > 0.8 ? 0.85 : 0.6) * style.size;
    const raise = chooseRaiseMove(view, seat, sizing);
    if (raise && isLegal(view, seat, raise)) return raise;
  }

  const callMargin = (view.street === 'preflop' && toCall <= view.bigBlind ? -0.05 : 0.02) - style.loose;
  if (effectiveEquity >= potOdds + callMargin) {
    const callMove: PokerMove = me.chips > toCall ? { type: 'call' } : { type: 'allIn' };
    if (isLegal(view, seat, callMove)) return callMove;
  }

  return { type: 'fold' };
}

export const pokerBot: BotDefinition<PokerState, PokerMove, PokerView> = {
  id: 'pokerface',
  name: 'Pokerface',
  levels: BOT_LEVELS,
  chooseMove: (ctx) => choosePokerMove(ctx),
};

/**
 * Figuren des Märchenstammtischs (#1069, F1): je Figur ein Spielstil. Die Kennung `mst-<figur>` verbindet den Bot
 * mit Porträt, Namen und Sprechzeilen der Oberfläche (`packages/ui/src/stammtisch`).
 */
export const STAMMTISCH_STYLES: Readonly<Record<string, { name: string; style: PokerStyle }>> = {
  muenchhausen: { name: 'Baron Münchhausen', style: { loose: 0.03, aggro: 0.6, bluff: 3, size: 1.2 } },
  rotkaeppchen: { name: 'Rotkäppchen', style: { loose: 0.04, aggro: -0.2, bluff: 0.5, size: 1 } },
  wolf: { name: 'Der Wolf', style: { loose: 0.08, aggro: 0.3, bluff: 1.5, size: 1.1 } },
  rumpelstilzchen: { name: 'Rumpelstilzchen', style: { loose: -0.07, aggro: 0.7, bluff: 0.4, size: 1.3 } },
  schulz: { name: 'Herr Schulz', style: { loose: -0.05, aggro: -0.6, bluff: 0.3, size: 0.8 } },
  seehas: { name: 'Der Seehas', style: { loose: 0, aggro: 0.4, bluff: 2, size: 0.45 } },
  eulenspiegel: { name: 'Till Eulenspiegel', style: { loose: 0.06, aggro: 0.2, bluff: 2.5, size: 1.5 } },
  frauholle: { name: 'Frau Holle', style: { loose: 0.1, aggro: -0.5, bluff: 0.3, size: 0.7 } },
  kater: { name: 'Der gestiefelte Kater', style: { loose: 0.02, aggro: 0.8, bluff: 1.6, size: 1.1 } },
  mephisto: { name: 'Mephisto', style: { loose: 0, aggro: 0.5, bluff: 1.8, size: 1.8 } },
  faust: { name: 'Doktor Faust', style: { loose: -0.04, aggro: 0.1, bluff: 0.2, size: 0.9 } },
};

export const stammtischBots: BotDefinition<PokerState, PokerMove, PokerView>[] = Object.entries(STAMMTISCH_STYLES).map(
  ([figure, { name, style }]) => ({
    id: `mst-${figure}`,
    name,
    levels: BOT_LEVELS,
    selectable: true,
    chooseMove: (ctx) => choosePokerMove(ctx, style),
  }),
);
