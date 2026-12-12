import { deriveItems, encodeLearnOption, resolveOptions, Rng, type ChoiceItem, type TaskItem } from '@brett-und-blatt/engine';
import { gameContractChecks, sampleLearnOptions } from '@brett-und-blatt/engine/testing';
import { describe, expect, it, test } from 'vitest';
import { gameModule, needsQuestion, quizLearningReport } from '../src';

describe('quiz-tic-tac-toe: allgemeine Prüfungen (ohne und mit Lernstoff)', () => {
  for (const check of gameContractChecks(gameModule, { randomGames: 12, extraOptionSets: [sampleLearnOptions('choice', 12), sampleLearnOptions('choice', 12, { antworten: 'tippen' })] })) test(check.name, check.run);
});

describe('quiz-tic-tac-toe: Frage vor dem Zug', () => {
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

describe('quiz-tic-tac-toe: typische Fehler (#1128)', () => {
  const addSame: TaskItem = {
    kind: 'task',
    id: 'n-1',
    prompt: '{a}/{n} + {b}/{n}',
    variables: 'a: 1..9; b: 1..9; n: 3..12',
    solution: '(a+b)/n',
    conditions: 'a + b < n',
    errors: 'nenner-addiert = (a+b)/(2*n)\nnur-zaehler = a+b',
  };
  it('die Quiz-Hülle meldet den gewählten Fehler und verbirgt die Regeln in der Sicht', () => {
    const quiz = gameModule;
    const items = deriveItems([addSame, { ...addSame, id: 'n-3' }], 'choice', Rng.fromSeed('s', 'fehler'));
    let state = quiz.setup(2, { lern: encodeLearnOption({ name: 'Brüche', kind: 'choice', items }) }, 'q');
    const q = state.quiz.questions[state.quiz.asked[0]!]!;
    expect(quiz.playerView(state, 0).quiz.current![0]!.traps).toBeUndefined();
    const wrong = q.traps!.findIndex((t) => t !== '-');
    state = quiz.applyMove(state, 0, { type: 'quizAnswer', option: wrong }).state;
    expect(quizLearningReport(quiz.playerView(state, 0), 0)).toEqual([{ row: q.id, sure: false, trap: q.traps![wrong] }]);
  });
});

describe('quiz-tic-tac-toe: Vergleichsaufgaben beim Tippen (#1392)', () => {
  const comparisons: ChoiceItem[] = (['<', '=', '>', '<'] as const).map((sign, i) => ({
    kind: 'choice',
    id: `z-${i}`,
    question: `Vergleiche: ${i} _ ${i + 1}`,
    correct: sign,
    wrong: (['<', '=', '>'] as const).filter((s) => s !== sign),
  }));

  it('meldet in der Sicht Vergleichsaufgaben, ohne die Antworten zu verraten', () => {
    const options = resolveOptions(gameModule, { lern: encodeLearnOption({ name: 'Vergleichen', kind: 'choice', items: comparisons }), antworten: 'tippen' });
    const state = gameModule.setup(2, options, 'zeichen');
    const seat = gameModule.currentPlayers(state).find((a): a is number => typeof a === 'number')!;
    const view = gameModule.playerView(state, seat);
    const question = view.quiz.current![seat]!;
    expect(question.options).toEqual([]);
    expect(question.signs).toBe(true);
  });
});

describe('quiz-tic-tac-toe: Sprechteile der Aufgaben (#1505)', () => {
  const task: TaskItem = { kind: 'task', id: 'n-7', prompt: 'Wie viel ist {a} plus {b}?', variables: 'a: 2..9; b: 2..9', solution: 'a + b' };

  it('die Teile kommen bis in die Frage der Sicht', () => {
    const items = deriveItems([task, { ...task, id: 'n-8' }], 'choice', Rng.fromSeed('s', 'teile'));
    const state = gameModule.setup(2, { lern: encodeLearnOption({ name: 'Plus', kind: 'choice', items }) }, 'q');
    const q = state.quiz.questions[state.quiz.asked[0]!]!;
    expect(q.speech?.length).toBeGreaterThan(1);
    expect(q.speech!.join('')).toBe(q.question);
    expect(gameModule.playerView(state, 0).quiz.current![0]!.speech).toEqual(q.speech);
  });
});
