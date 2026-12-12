import type { BotDefinition, BotLevel } from '@brett-und-blatt/engine';
import type { WhoHasMove, WhoHasView } from './rules';

/** Reaktionszeit in Millisekunden: [Basis, Zufallsspanne]. */
const REACT_MS: Record<BotLevel, [number, number]> = {
  easy: [4_000, 3_000],
  medium: [2_500, 2_000],
  hard: [1_200, 1_200],
};

/**
 * Kettenläufer: meldet sich für alle Karten seines Platzes (`botClaim`). Die Regeln legen die gesuchte Karte, wenn der
 * Platz sie hält; sonst markiert der Zug den Platz nur als Bot, danach wartet er, bis seine Karte gesucht wird.
 */
export const chainBot: BotDefinition<WhoHasView, WhoHasMove> = {
  id: 'kettenlaeufer',
  name: 'Kettenläufer',
  levels: ['easy', 'medium', 'hard'],
  chooseMove: () => ({ type: 'botClaim' }),
  delayMs({ level, rng }) {
    const [base, spread] = REACT_MS[level];
    return base + Math.floor(rng.next() * spread);
  },
};
