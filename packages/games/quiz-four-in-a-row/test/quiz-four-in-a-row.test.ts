import { resolveOptions } from '@brett-und-blatt/engine';
import { gameContractChecks, sampleLearnOptions } from '@brett-und-blatt/engine/testing';
import { describe, expect, it, test } from 'vitest';
import { gameModule, needsQuestion, quizLearningReport } from '../src';

describe('quiz-four-in-a-row: allgemeine Prüfungen (ohne und mit Lernstoff)', () => {
  for (const check of gameContractChecks(gameModule, { randomGames: 12, extraOptionSets: [sampleLearnOptions('choice', 12)] })) test(check.name, check.run);
});

describe('quiz-four-in-a-row: Frage vor dem Zug', () => {
  const options = resolveOptions(gameModule, sampleLearnOptions('choice', 12));

  it('ohne Stoff spielt es sich wie das Spiel selbst', () => {
    const state = gameModule.setup(2, resolveOptions(gameModule), 'ohne');
    const seat = gameModule.currentPlayers(state).find((a): a is number => typeof a === 'number')!;
    expect(needsQuestion(state.quiz, seat)).toBe(false);
    expect(gameModule.legalMoves(state, seat).every((m) => m.type === 'play')).toBe(true);
  });

  it('erst die Frage, richtig: ziehen; die Sicht verrät die Lösung nicht', () => {
    let state = gameModule.setup(2, options, 'mit');
    const seat = gameModule.currentPlayers(state).find((a): a is number => typeof a === 'number')!;
    expect(gameModule.legalMoves(state, seat).every((m) => m.type === 'quizAnswer')).toBe(true);
    const view = gameModule.playerView(state, seat);
    expect(view.quiz.questions).toEqual([]);
    expect(view.quiz.current![seat]!.correct).toBe(-1);
    const q = state.quiz.questions[state.quiz.asked[seat]!]!;
    state = gameModule.applyMove(state, seat, { type: 'quizAnswer', option: q.correct }).state;
    expect(gameModule.legalMoves(state, seat).every((m) => m.type === 'play')).toBe(true);
    expect(quizLearningReport(gameModule.playerView(state, seat), seat)).toEqual([{ row: q.id, sure: true }]);
  });

  it('falsch: ein Zufallszug, danach kommt die nächste Frage', () => {
    let state = gameModule.setup(2, options, 'falsch');
    const seat = gameModule.currentPlayers(state).find((a): a is number => typeof a === 'number')!;
    const q = state.quiz.questions[state.quiz.asked[seat]!]!;
    const result = gameModule.applyMove(state, seat, { type: 'quizAnswer', option: (q.correct + 1) % q.options.length });
    state = result.state;
    expect(result.events.some((e) => e.type === 'quizRandomMove')).toBe(true);
    expect(state.quiz.last).toMatchObject({ seat, right: false });
    expect(quizLearningReport(state, seat)).toEqual([{ row: q.id, sure: false }]);
  });
});
