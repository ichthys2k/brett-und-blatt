import { Rng } from '@brett-und-blatt/engine';
import { gameContractChecks, sampleLearnOptions } from '@brett-und-blatt/engine/testing';
import { describe, expect, it, test } from 'vitest';
import { buttonLearningReport, gameModule, type ButtonMove, type ButtonState } from '../src';

describe('button-quiz: allgemeine Prüfungen', () => {
  for (const check of gameContractChecks(gameModule, { randomGames: 6, extraOptionSets: [sampleLearnOptions('choice', 14), { scoring: 'shared', classGoal: '40' }] })) test(check.name, check.run, 180_000);
});

/** Der Spielstand mit Lösung: nur die Tests dürfen ihn kennen. */
const start = (seats = 3, opts = {}, seed = 'x'): ButtonState => gameModule.setup(seats, opts, seed);
const apply = (s: ButtonState, actor: number | 'system', move: ButtonMove): ButtonState => gameModule.applyMove(s, actor, move).state;
const right = (s: ButtonState) => s.questions[s.round]!.correct;
const wrong = (s: ButtonState) => [0, 1, 2, 3].find((o) => o !== right(s) && !s.ruledOut.includes(o))!;

describe('button-quiz: Regeln', () => {
  it('der erste Buzzer darf antworten, die anderen nicht', () => {
    let s = start();
    expect(gameModule.legalMoves(s, 1)).toEqual([{ type: 'buzz' }]);
    s = apply(s, 1, { type: 'buzz' });
    expect(s.phase).toBe('answer');
    expect(s.buzzer).toBe(1);
    expect(gameModule.legalMoves(s, 0)).toEqual([]);
    expect(gameModule.legalMoves(s, 1)).toHaveLength(4);
    expect(gameModule.isLegal!(s, 0, { type: 'buzz' })).toBe(false);
    expect(gameModule.isLegal!(s, 0, { type: 'pick', option: 0 })).toBe(false);
  });

  it('richtig gibt Pluspunkte und löst auf', () => {
    let s = start();
    s = apply(s, 2, { type: 'buzz' });
    s = apply(s, 2, { type: 'pick', option: right(s) });
    expect(s.phase).toBe('reveal');
    expect(s.scores).toEqual([0, 0, 10]);
    expect(s.solver).toBe(2);
  });

  it('falsch kostet Punkte, sperrt den Platz und öffnet die Frage erneut', () => {
    let s = start();
    s = apply(s, 0, { type: 'buzz' });
    s = apply(s, 0, { type: 'pick', option: wrong(s) });
    expect(s.scores).toEqual([-10, 0, 0]);
    expect(s.phase).toBe('ask');
    expect(s.ruledOut).toHaveLength(1);
    expect(gameModule.legalMoves(s, 0)).toEqual([]);
    expect(gameModule.currentPlayers(s)).not.toContain(0);
    s = apply(s, 1, { type: 'buzz' });
    expect(gameModule.legalMoves(s, 1).map((m) => (m as { option: number }).option)).not.toContain(s.ruledOut[0]);
    s = apply(s, 1, { type: 'pick', option: right(s) });
    expect(s.scores).toEqual([-10, 10, 0]);
  });

  it('halbe Minuspunkte lassen sich wählen', () => {
    let s = start(2, { penalty: 'half' });
    s = apply(s, 0, { type: 'buzz' });
    s = apply(s, 0, { type: 'pick', option: wrong(s) });
    expect(s.scores[0]).toBe(-5);
  });

  it('wenn alle falsch liegen, wird ohne Sieger aufgelöst', () => {
    let s = start(2);
    for (const seat of [0, 1]) {
      s = apply(s, seat, { type: 'buzz' });
      s = apply(s, seat, { type: 'pick', option: wrong(s) });
    }
    expect(s.phase).toBe('reveal');
    expect(s.solver).toBeNull();
    expect(s.scores).toEqual([-10, -10]);
  });

  it('Zeitablauf: ohne Buzzer keine Punkte, nach dem Buzzer wie falsch', () => {
    let s = start();
    s = apply(s, 'system', { type: 'close' });
    expect(s.phase).toBe('reveal');
    expect(s.scores).toEqual([0, 0, 0]);
    s = apply(s, 'system', { type: 'next' });
    expect(s.phase).toBe('ask');
    expect(s.locked).toEqual([]);
    s = apply(s, 1, { type: 'buzz' });
    s = apply(s, 'system', { type: 'close' });
    expect(s.scores).toEqual([0, -10, 0]);
    expect(s.phase).toBe('ask');
  });

  it('verbirgt die Lösung bis zur Auflösung', () => {
    let s = start();
    expect(gameModule.playerView(s, 0).questions[0]!.correct).toBe(-1);
    expect(gameModule.playerView(s, 0).questions.filter((q) => q)).toHaveLength(1);
    s = apply(s, 0, { type: 'buzz' });
    expect(gameModule.playerView(s, 1).questions[0]!.correct).toBe(-1);
    s = apply(s, 0, { type: 'pick', option: right(s) });
    expect(gameModule.playerView(s, 1).questions[0]!.correct).toBe(right(s));
  });

  it('gibt die Erklärung zur Frage erst mit der Auflösung in die Sicht', () => {
    let s = start();
    s = { ...s, questions: s.questions.map((q) => (q ? { ...q, info: 'Erklärung zur Lösung' } : q)) };
    for (const seat of [0, 1, 'spectator'] as const) expect(gameModule.playerView(s, seat).questions[0]!.info).toBe('');
    s = apply(s, 0, { type: 'buzz' });
    for (const seat of [0, 1, 'spectator'] as const) expect(gameModule.playerView(s, seat).questions[0]!.info).toBe('');
    s = apply(s, 0, { type: 'pick', option: right(s) });
    expect(gameModule.playerView(s, 1).questions[0]!.info).toBe('Erklärung zur Lösung');
  });

  it('beschriftet die Fragenzahl so, wie sie gespielt wird', () => {
    const count = gameModule.options.find((o) => o.id === 'count')!;
    for (const choice of count.choices!) expect(start(2, { count: choice.value }).questions).toHaveLength(Number(choice.label));
  });

  it('nach der letzten Frage gewinnt, wer die meisten Punkte hat', () => {
    let s = start(2, { count: '10' });
    const total = s.questions.length;
    for (let i = 0; i < total; i++) {
      s = apply(s, 1, { type: 'buzz' });
      s = apply(s, 1, { type: 'pick', option: right(s) });
      s = apply(s, 'system', { type: 'next' });
    }
    expect(s.phase).toBe('finished');
    expect(gameModule.result(s)).toEqual({ kind: 'win', winners: [1] });
    expect(gameModule.currentPlayers(s)).toEqual([]);
  });

  it('meldet den Lernstand nur dem betroffenen Platz', () => {
    let s = gameModule.setup(3, sampleLearnOptions('choice', 14), 'lern');
    s = apply(s, 1, { type: 'buzz' });
    s = apply(s, 1, { type: 'pick', option: wrong(s) });
    s = apply(s, 2, { type: 'buzz' });
    s = apply(s, 2, { type: 'pick', option: right(s) });
    expect(buttonLearningReport(s, 1)).toEqual([{ row: expect.any(String), sure: false }]);
    expect(buttonLearningReport(s, 2)).toEqual([{ row: expect.any(String), sure: true }]);
    expect(buttonLearningReport(s, 0)).toEqual([]);
  });
});

describe('button-quiz: Bots', () => {
  const bot = gameModule.bots![0]!;
  const ctx = (s: ButtonState, seat: number) => ({ module: gameModule, view: gameModule.playerView(s, seat), seat, level: 'hard' as const, rng: Rng.fromSeed('b', 'x'), timeBudgetMs: 100, now: Date.now });

  it('buzzern, antworten mit erlaubtem Zug und nehmen „Weiter“', () => {
    let s = start();
    expect(bot.chooseMove(ctx(s, 0))).toEqual({ type: 'buzz' });
    s = apply(s, 0, { type: 'buzz' });
    const pick = bot.chooseMove(ctx(s, 0)) as ButtonMove;
    expect(gameModule.isLegal!(s, 0, pick)).toBe(true);
    s = apply(s, 0, { type: 'pick', option: right(s) });
    expect(bot.chooseMove(ctx(s, 0))).toEqual({ type: 'next' });
  });

  it('kennt aus dem Katalog die Lösung und trifft auf „schwer“ meist', () => {
    let hits = 0;
    for (let i = 0; i < 20; i++) {
      let s = start(2, {}, `bot${i}`);
      s = apply(s, 0, { type: 'buzz' });
      const move = bot.chooseMove({ ...ctx(s, 0), rng: Rng.fromSeed('b', String(i)) }) as { option: number };
      if (move.option === right(s)) hits++;
    }
    expect(hits).toBeGreaterThanOrEqual(15);
  });
});
