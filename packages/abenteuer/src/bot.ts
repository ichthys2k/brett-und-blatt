/** Einfacher gieriger Bot: spielt, was gerade am meisten bringt. Sieht nur die Sicht seines Platzes. */
import { cardDef } from './cards';
import { foeMove, grumbleBase, legalMoves, modified, reserveCap } from './encounter';
import { snackDef } from './items';
import type { CardDef, Effect, EncounterView, Move } from './types';

/** Mut, den die Ankündigungen einen Platz kosten würden (ohne Gelassenheit). */
function incoming(view: EncounterView, seat: number): number {
  let sum = 0;
  for (const foe of view.foes) {
    if (foe.grummel <= 0) continue;
    for (const e of foeMove(foe).effects) {
      if (e.kind === 'grumble' && (e.all || foe.intent.target === seat)) {
        sum += modified(grumbleBase(foe, e.amount), foe.statuses, view.players[seat]!.statuses) * (e.times ?? 1);
      }
    }
  }
  return sum;
}

function effectValue(view: EncounterView, effect: Effect, card: Pick<CardDef, 'cost' | 'honey'>, target: number | undefined): number {
  const seat = view.seat;
  const me = view.players[seat]!;
  const living = view.foes.flatMap((f, i) => (f.grummel > 0 ? [i] : []));
  const rounds = Math.max(0, 6 - view.round);
  const seats = (to: 'self' | 'target' | 'party') => (to === 'self' ? [seat] : to === 'target' ? [target!] : view.players.flatMap((p, i) => (p.out ? [] : [i])));
  switch (effect.kind) {
    case 'soothe': {
      const honey = card.honey === 'all' ? me.honey : 0;
      let value = 0;
      for (const i of effect.to === 'foes' ? living : [target!]) {
        const foe = view.foes[i]!;
        const power = modified(effect.amount + (effect.perHoney ?? 0) * honey, me.statuses, foe.statuses) * (effect.times ?? 1);
        const done = Math.max(0, Math.min(foe.grummel, power - foe.calm));
        // Angeschlagene zuerst; wer lacht, stört nicht mehr.
        value += done + Math.min(power, foe.calm) * 0.3 + (done >= foe.grummel ? 9 : done / foe.grummel);
      }
      return value;
    }
    case 'calm': {
      let value = 0;
      for (const s of seats(effect.to)) {
        const p = view.players[s]!;
        const need = Math.max(0, incoming(view, s) - p.calm);
        const useful = Math.min(effect.amount, need);
        value += useful * (p.courage <= need ? 2.5 : 1.1);
      }
      return value;
    }
    case 'status': {
      const many = effect.to === 'foes' ? living.length : effect.to === 'party' ? seats('party').length : 1;
      if (effect.status === 'momentum') return effect.amount * rounds * 1.5 * many;
      if (effect.status === 'giggle') return effect.amount * 1.8 * many;
      return (effect.status === 'touched' ? 3 : 2.5) * many;
    }
    case 'draw':
      return effect.count * (me.energy > card.cost ? 2 : 0.2);
    case 'energy':
      return effect.amount * 3;
    case 'honey':
      return Math.min(effect.amount, reserveCap(me) - me.honey) * 2;
    case 'courage':
      return seats(effect.to).reduce((sum, s) => {
        const p = view.players[s]!;
        return sum + Math.min(effect.amount, p.maxCourage - p.courage) * (p.courage < 15 ? 1.5 : 0.6);
      }, 0);
  }
}

/** Vorräte hebt der Bot auf, bis es eng wird oder ein großes Gegenüber da ist. */
function snackMove(view: EncounterView): Move | null {
  const me = view.players[view.seat]!;
  const tight = me.courage - Math.max(0, incoming(view, view.seat) - me.calm) < 14;
  const big = view.foes.some((f) => f.grummel > 30 && (f.id === 'owl' || f.id === 'yawn-dragon'));
  if (!tight && !big) return null;
  let best: Move | null = null;
  let bestValue = 7;
  for (const move of legalMoves(view, view.seat)) {
    if (move.type !== 'snack') continue;
    const snack = snackDef(me.snacks[move.slot]!);
    const value = snack.effects.reduce((sum, e) => sum + effectValue(view, e, { cost: 0 }, move.target), 0);
    if (value > bestValue) {
      best = move;
      bestValue = value;
    }
  }
  return best;
}

export function botMove(view: EncounterView): Move {
  const me = view.players[view.seat]!;
  const snack = snackMove(view);
  if (snack) return snack;
  let best: Move = { type: 'ready' };
  let bestScore = 0.4;
  for (const move of legalMoves(view, view.seat)) {
    if (move.type !== 'play') continue;
    const card = cardDef(me.hand.find((c) => c.uid === move.uid)!.card);
    let value = card.effects.reduce((sum, e) => sum + effectValue(view, e, card, move.target), 0);
    if (card.habit) value += Math.max(0, 5 - view.round) * 3;
    // Den Vorrat nicht für wenig verschwenden.
    if (card.honey === 'all' && me.honey < 2) value *= 0.5;
    // Anlauf wächst mit jeder Karte: den großen Sprung zuletzt.
    if (card.honey === 'all' && card.hero === 'hare' && me.energy > card.cost) value *= 0.4;
    const score = value / (card.cost + 0.4);
    if (score > bestScore) {
      best = move;
      bestScore = score;
    }
  }
  return best;
}
