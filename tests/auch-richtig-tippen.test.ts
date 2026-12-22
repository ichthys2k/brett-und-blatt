import { describe, expect, it } from 'vitest';
import { encodeLearnOption, resolveOptions, type ChoiceItem, type GameModule, type Options, withQuiz } from '../packages/engine/src';
import { gameModule as drachenspiel } from '../packages/games/drachenspiel/src';
import { gameModule as knowledgeWheel } from '../packages/games/knowledge-wheel/src';
import { gameModule as ticTacToe } from '../packages/games/tic-tac-toe/src';
import { gameModule as treasureLadder } from '../packages/games/treasure-ladder/src';

const quizTicTacToe = withQuiz(ticTacToe);

/*
 * Alternativen aus „Auch richtig“ beim Tippen, in jedem Spiel mit getippten Antworten vom Wert der Option `lern` bis zur Wertung: Die
 * Alternative zählt nach der Regel der Karte, und die Sicht der offenen Frage verrät sie nicht.
 */

const items: ChoiceItem[] = Array.from({ length: 24 }, (_, i) => ({
  kind: 'choice',
  id: `n-${i}`,
  question: `Frage ${i}`,
  correct: `Lösung${'abcdefghijklmnopqrstuvwxyz'[i]}`,
  wrong: ['falscheins', 'falschzwei', 'falschdrei'],
  typing: 'akzente',
  aliases: ['Geheimwort'],
}));
const lern = encodeLearnOption({ name: 'Begriffe', kind: 'choice', items });

type AnyModule = GameModule<unknown, { type: string; text?: string }, unknown>;
interface Case {
  name: string;
  module: unknown;
  seats: number;
  options?: Options;
  typed: string;
  /** War die letzte getippte Antwort richtig? */
  right: (state: never) => boolean;
}

const cases: Case[] = [
  { name: 'Quiz-Hülle', module: quizTicTacToe, seats: 2, typed: 'quizTyped', right: (s: { quiz: { lasts: ({ right: boolean } | null)[] } }) => s.quiz.lasts.some((l) => l?.right === true) },
  { name: 'Drachenspiel', module: drachenspiel, seats: 2, options: { knappen: 'quiz', deckSelection: 'forest' }, typed: 'learnTyped', right: (s: { learn: { last: { right: boolean } } }) => s.learn.last.right },
  { name: 'Wissensrad', module: knowledgeWheel, seats: 2, typed: 'typed', right: (s: { last: { right: boolean } }) => s.last.right },
  { name: 'Schatzleiter', module: treasureLadder, seats: 1, typed: 'typed', right: (s: { outcome: string | null }) => s.outcome !== 'lost' },
];

describe('„Auch richtig“ zählt beim Tippen', () => {
  it.each(cases)('$name', ({ module, seats, options, typed, right }) => {
    const game = module as AnyModule;
    let state = game.setup(seats, resolveOptions(game, { ...options, lern, antworten: 'tippen' }), 'auch-richtig');
    const actor = () => game.currentPlayers(state)[0]!;
    // Bis zur ersten Frage irgendwie weiterspielen; „Zug beenden“ steht hinten, darum der letzte Zug.
    for (let i = 0; i < 60 && !game.legalMoves(state, actor()).some((m) => m.type === typed); i++) state = game.applyMove(state, actor(), game.legalMoves(state, actor()).at(-1)!).state;
    const seat = actor();
    expect(game.legalMoves(state, seat).some((m) => m.type === typed)).toBe(true);
    const view = JSON.stringify(game.playerView(state, seat as number));
    expect(view).not.toContain('Geheimwort');
    expect(view).toContain('"numeric":false');
    const answer = (text: string) => right(game.applyMove(state, seat, { type: typed, text }).state as never);
    expect(answer('Geheimwort')).toBe(true);
    expect(answer('geheimwort')).toBe(false);
    expect(answer('falscheins')).toBe(false);
  });
});
