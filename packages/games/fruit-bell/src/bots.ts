import type { BotDefinition, BotLevel } from '@brett-und-blatt/engine';
import { viewTops, type FruitBellMove, type FruitBellState, type FruitBellView } from './rules';

/**
 * Bot „Krämer“ (Porträt wie im Marktplatz): rein reaktiv. Die Spielleitung fragt sie nur, wenn es einen Treffer gibt
 * (`currentPlayers`); ihre Bedenkpause ist die Reaktionszeit. Kommt vorher eine neue Karte oder
 * läutet jemand anderes, verfällt der geparkte Zug – so „übersieht“ sie Treffer ganz von selbst.
 */
const REACTION: Record<BotLevel, { base: number; spread: number; miss: number }> = {
  easy: { base: 1_600, spread: 1_000, miss: 0.2 },
  medium: { base: 900, spread: 600, miss: 0.05 },
  hard: { base: 550, spread: 350, miss: 0 },
};

/** Zuschlag je sichtbarer Karte über drei – mehr Karten heißt länger zählen. */
const PER_CARD_MS = 120;
/** So lange „schläft“ sie, wenn sie einen Treffer übersieht. */
const MISS_MS = 6_000;

export const fruitBellBot: BotDefinition<FruitBellState, FruitBellMove, FruitBellView> = {
  id: 'kraemer',
  name: 'Krämer',
  levels: ['easy', 'medium', 'hard'],
  chooseMove({ view }) {
    return { type: 'ring', seen: view.epoch };
  },
  delayMs({ view, level, rng }) {
    const r = REACTION[level];
    if (rng.chance(r.miss)) return MISS_MS;
    const visible = viewTops(view).filter((c) => c !== null).length;
    const sign = view.options.rule === 'sign' && view.target !== 5 ? 150 : 0;
    return r.base + rng.int(r.spread) + Math.max(0, visible - 3) * PER_CARD_MS + sign;
  },
};
