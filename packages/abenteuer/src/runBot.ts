/** Gieriger Bot für den ganzen Lauf. Sieht nur die Sicht seines Platzes. */
import { botMove } from './bot';
import { cardDef } from './cards';
import { EVENTS, type Boon } from './events';
import { HEROES } from './heroes';
import { legalMoves, nodeById, type RunMove, type RunPlayer, type RunView } from './run';
import type { Effect } from './types';
import type { NodeType } from './map';

/** Grobe Güte einer Karte je Tatendrang, für Belohnung, Kauf und Verbessern. */
function cardScore(id: string): number {
  const card = cardDef(id);
  const value = (e: Effect): number => {
    switch (e.kind) {
      case 'soothe':
        return (e.amount + (e.perHoney ?? 0) * 2) * (e.times ?? 1) * (e.to === 'foes' ? 1.7 : 1);
      case 'calm':
        return e.amount * (e.to === 'party' ? 1.5 : 0.9);
      case 'status':
        return e.amount * (e.status === 'momentum' ? 5 : 1.5) * (e.to === 'foes' || e.to === 'party' ? 1.6 : 1);
      case 'draw':
        return e.count * 2.5;
      case 'energy':
        return e.amount * 5;
      case 'honey':
        return e.amount * 1.5;
      case 'courage':
        return e.amount * (e.to === 'party' ? 2 : 1.2);
    }
  };
  let score = card.effects.reduce((sum, e) => sum + value(e), 0);
  if (card.habit) score += card.habit.effects.reduce((sum, e) => sum + value(e), 0) * 3;
  return score / (card.cost + 0.6);
}

/** Ab dieser Güte lohnt sich eine neue Karte. */
const WORTH = 5;

function nodeScore(type: NodeType, player: RunPlayer): number {
  const share = player.courage / player.maxCourage;
  switch (type) {
    case 'campfire':
      return share < 0.6 ? 9 : 4;
    case 'trial':
      return share > 0.75 ? 6 : 0;
    case 'merchant':
      return player.coins >= 75 ? 6 : 2;
    case 'treasure':
      return 8;
    case 'event':
      return share < 0.5 ? 5 : 4;
    case 'encounter':
      return share < 0.4 ? 1 : 3;
    case 'guardian':
      return 1;
  }
}

function boonScore(player: RunPlayer, boon: Boon): number {
  const missing = player.maxCourage - player.courage;
  switch (boon.kind) {
    case 'coins':
      return boon.amount * 0.15;
    case 'courage':
      return (boon.amount > 0 ? Math.min(boon.amount, missing) : boon.amount * (player.courage < 15 ? 3 : 0.8)) * 0.8;
    case 'maxCourage':
      return boon.amount;
    case 'keepsake':
      return 10;
    case 'upgrade':
      return 6;
    case 'snack':
      return player.snacks.length < 3 ? 5 : 0;
    case 'remove':
      return 4;
    case 'card':
      return 3;
  }
}

function best<T>(items: readonly T[], score: (item: T) => number): T {
  return items.reduce((a, b) => (score(b) > score(a) ? b : a));
}

export function runBotMove(view: RunView): RunMove {
  const { phase, seat } = view;
  if (phase.kind === 'encounter') return botMove(phase.encounter);
  const player = view.players[seat]!;
  const moves = legalMoves(view, seat);
  const starter = new Set(HEROES[player.hero].starterDeck);
  switch (phase.kind) {
    case 'heroes': {
      // Möglichst jemand, den noch niemand hat.
      const taken = new Set(view.players.flatMap((p, i) => (phase.done[i] ? [p.hero] : [])));
      const open = moves.filter((m) => m.type === 'hero' && !taken.has(m.hero));
      return open[seat % Math.max(1, open.length)] ?? moves[0]!;
    }
    case 'map':
      return best(moves, (m) => (m.type === 'vote' ? nodeScore(nodeById(view.map, m.node).type, player) : 0));
    case 'reward': {
      const score = (m: RunMove) => (m.type === 'take-card' ? cardScore(phase.cards[seat]![m.index]!) : player.deck.length > 18 ? 99 : WORTH);
      return best(moves, score);
    }
    case 'treasure':
      return moves[0]!;
    case 'campfire': {
      if (player.courage < player.maxCourage * 0.65) return { type: 'rest' };
      const upgrades = moves.filter((m) => m.type === 'upgrade');
      return upgrades.length > 0 ? best(upgrades, (m) => cardScore(player.deck[m.index]!)) : { type: 'rest' };
    }
    case 'merchant': {
      const shop = phase.shops[seat]!;
      const keepsake = moves.find((m) => m.type === 'buy-keepsake');
      if (keepsake) return keepsake;
      const cards = moves.filter((m) => m.type === 'buy-card').filter((m) => cardScore(shop.cards[m.index]!.id) > WORTH + 1);
      if (cards.length > 0 && player.deck.length <= 18) return best(cards, (m) => cardScore(shop.cards[m.index]!.id));
      const removal = moves.find((m) => m.type === 'remove-card' && starter.has(player.deck[m.index]!));
      if (removal) return removal;
      return moves.find((m) => m.type === 'buy-snack') ?? { type: 'leave' };
    }
    case 'event': {
      const options = EVENTS[phase.event]!.options;
      return best(moves, (m) => (m.type === 'choose' ? options.find((o) => o.id === m.option)!.boons.reduce((sum, b) => sum + boonScore(player, b), 0) : 0));
    }
    case 'over':
      throw new Error('Der Lauf ist zu Ende.');
  }
}
