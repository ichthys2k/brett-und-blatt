import type { BotDefinition } from '@brett-und-blatt/engine';
import type { MutschelMove, MutschelState } from './rules';

/**
 * Mutschel-Bot. Fast alles im Spiel ist Glück (nur „Würfeln“ oder „Blasen“); nur bei der Kleinen Hausnummer mit
 * drei Würfen gibt es etwas zu entscheiden: Der Bot lässt kleine Würfel liegen und wirft die großen neu.
 * - leicht: wirft immer alles neu
 * - mittel: lässt Einser und Zweier liegen (im zweiten Wurf auch Dreier)
 * - schwer: wie mittel, hört aber auf, wenn die Hausnummer 1xx oder 2xx mit kleinen Ziffern steht
 */
export const mutschelBot: BotDefinition<MutschelState, MutschelMove> = {
  id: 'mutscheltag',
  name: 'Mutschel-Max',
  levels: ['easy', 'medium', 'hard'],
  chooseMove(ctx) {
    const { view, level } = ctx;
    const moves = ctx.module.legalMoves(view, ctx.seat);
    if (moves.length === 0) throw new Error('Kein Zug');
    const roll = moves.find((m) => m.type === 'roll');
    const stop = moves.find((m) => m.type === 'stop');
    if (!stop || !view.dice) return roll ?? moves[0]!;
    if (level === 'easy') return roll ?? stop;
    // Schwelle: im ersten Wurf bleiben Einser und Zweier liegen, im zweiten auch Dreier.
    const limit = view.throws === 1 ? 2 : 3;
    const wanted = view.dice.map((d) => d <= limit);
    const diff = wanted.findIndex((w, i) => w !== view.held[i]);
    if (diff >= 0) return { type: 'toggleHold', index: diff };
    if (level === 'hard' && view.dice.every((d) => d <= 2)) return stop;
    return roll ?? stop;
  },
};
