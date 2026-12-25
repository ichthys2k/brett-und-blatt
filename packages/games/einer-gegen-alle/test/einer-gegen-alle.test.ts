import { Rng } from '@brett-und-blatt/engine';
import { gameContractChecks, sampleLearnOptions } from '@brett-und-blatt/engine/testing';
import { describe, expect, it, test } from 'vitest';
import { challengerBase, challengerOf, classLearningReport, gameModule, type ClassMove, type ClassState } from '../src';

describe('einer-gegen-alle: allgemeine Prüfungen', () => {
  for (const check of gameContractChecks(gameModule, { randomGames: 6, extraOptionSets: [sampleLearnOptions('choice', 14), { wechsel: 'ja' }, { advance: 'lead', seconds: 'none' }] })) test(check.name, check.run, 180_000);
});

/** Der Spielstand mit Lösung: nur die Tests dürfen ihn kennen. */
const start = (seats = 4, opts = {}, seed = 'x'): ClassState => gameModule.setup(seats, opts, seed);
const apply = (s: ClassState, actor: number | 'system', move: ClassMove): ClassState => gameModule.applyMove(s, actor, move).state;
const right = (s: ClassState) => s.questions[s.round]!.correct;
const wrong = (s: ClassState) => [0, 1, 2, 3].find((o) => o !== right(s))!;
const answer = (s: ClassState, seat: number, ok: boolean) => apply(s, seat, { type: 'answer', option: ok ? right(s) : wrong(s) });
/** Die Klasse (Plätze 1 bis n−1) antwortet; `oks` je Platz, true = richtig. */
const classAnswers = (s: ClassState, oks: boolean[]) => oks.reduce((state, ok, i) => answer(state, i + 1, ok), s);

describe('einer-gegen-alle: Regeln', () => {
  it('erst antwortet die Klasse, der Herausforderer wartet', () => {
    const s = start();
    expect(gameModule.currentPlayers(s)).toEqual([1, 2, 3, 'system']);
    expect(gameModule.legalMoves(s, 0)).toEqual([]);
    expect(gameModule.legalMoves(s, 2)).toHaveLength(4);
    expect(gameModule.isLegal!(s, 0, { type: 'answer', option: 0 })).toBe(false);
  });

  it('wenn alle der Klasse abgegeben haben, ist der Herausforderer dran', () => {
    let s = classAnswers(start(), [true, false, true]);
    expect(s.phase).toBe('challenger');
    expect(s.classDist).toEqual([0, 1, 2, 3].map((o) => (o === right(s) ? 2 : o === wrong(s) ? 1 : 0)));
    expect(gameModule.currentPlayers(s)).toEqual([0, 'system']);
    expect(gameModule.isLegal!(s, 1, { type: 'answer', option: 0 })).toBe(false);
    s = answer(s, 0, true);
    expect(s.phase).toBe('reveal');
  });

  it('Klasse: richtige Antworten zählen 1, Herausforderer: Klassengröße plus falsche Klassenantworten', () => {
    let s = classAnswers(start(), [true, false, true]);
    s = answer(s, 0, true);
    expect(s.classScore).toBe(2);
    // Klassengröße 3 + 1 falsche Klassenantwort
    expect(s.challengerScore).toBe(4);
    expect(s.outcome).toMatchObject({ classRight: 2, classGain: 2, challengerRight: true, challengerGain: 4, base: 3 });
  });

  it('der Herausforderer liegt falsch: 0 Punkte', () => {
    let s = classAnswers(start(), [true, true, true]);
    s = answer(s, 0, false);
    expect(s.classScore).toBe(3);
    expect(s.challengerScore).toBe(0);
  });

  it('Aufholrunde: Wer falsch lag, bekommt bei einer richtigen Antwort in der nächsten Runde doppelt', () => {
    let s = classAnswers(start(), [false, true, true]);
    s = answer(s, 0, true);
    expect(s.behind).toEqual([false, true, false, false]);
    s = apply(s, 'system', { type: 'next' });
    s = classAnswers(s, [true, true, false]);
    s = answer(s, 0, true);
    // Runde 2: Platz 1 doppelt (2), Platz 2 einfach (1)
    expect(s.outcome!.classGain).toBe(3);
    expect(s.behind).toEqual([false, false, false, true]);
  });

  it('niemand scheidet aus: Wer falsch lag, antwortet in der nächsten Runde wieder', () => {
    let s = classAnswers(start(), [false, false, false]);
    s = answer(s, 0, true);
    s = apply(s, 'system', { type: 'next' });
    expect(gameModule.currentPlayers(s)).toEqual([1, 2, 3, 'system']);
  });

  it('Joker „Klasse fragen“ zeigt die Verteilung, aber keine Namen; nur einmal', () => {
    let s = classAnswers(start(), [true, true, false]);
    const hidden = gameModule.playerView(s, 0);
    expect(hidden.classDist).toBeNull();
    s = apply(s, 0, { type: 'joker', kind: 'ask' });
    const view = gameModule.playerView(s, 0);
    expect(view.classDist).not.toBeNull();
    expect(view.answers).toEqual([null, null, null, null]);
    expect(gameModule.isLegal!(s, 0, { type: 'joker', kind: 'ask' })).toBe(false);
    expect(s.phase).toBe('challenger');
    // halbe Klassengröße (3 → 2) plus 1 falsche Antwort
    s = answer(s, 0, true);
    expect(s.challengerScore).toBe(3);
    // Der Joker ist verbraucht, auch in der nächsten Runde.
    s = classAnswers(apply(s, 'system', { type: 'next' }), [true, true, true]);
    expect(gameModule.legalMoves(s, 0).some((m) => m.type === 'joker' && m.kind === 'ask')).toBe(false);
    expect(gameModule.legalMoves(s, 0).some((m) => m.type === 'joker' && m.kind === 'fifty')).toBe(true);
  });

  it('Joker „50:50“ streicht zwei falsche Antworten, nie die richtige', () => {
    for (let i = 0; i < 12; i++) {
      let s = classAnswers(start(3, {}, `f${i}`), [true, true]);
      s = apply(s, 0, { type: 'joker', kind: 'fifty' });
      expect(s.removed).toHaveLength(2);
      expect(s.removed).not.toContain(right(s));
      const options = gameModule.legalMoves(s, 0).flatMap((m) => (m.type === 'answer' ? [m.option] : []));
      expect(options).toHaveLength(2);
      expect(options).toContain(right(s));
      expect(gameModule.isLegal!(s, 0, { type: 'answer', option: s.removed[0]! })).toBe(false);
    }
  });

  it('beide Joker in einer Runde halbieren zweimal', () => {
    expect(challengerBase(20, { ask: false, fifty: false })).toBe(20);
    expect(challengerBase(20, { ask: true, fifty: false })).toBe(10);
    expect(challengerBase(20, { ask: true, fifty: true })).toBe(5);
    expect(challengerBase(3, { ask: true, fifty: true })).toBe(1);
  });

  it('Zeitablauf: Die Klasse ohne Antwort zählt als falsch, der Herausforderer ohne Antwort bekommt 0', () => {
    let s = start();
    s = answer(s, 1, true);
    s = apply(s, 'system', { type: 'close' });
    expect(s.phase).toBe('challenger');
    expect(s.classDist!.reduce((a, b) => a + b, 0)).toBe(1);
    s = apply(s, 'system', { type: 'close' });
    expect(s.phase).toBe('reveal');
    expect(s.classScore).toBe(1);
    expect(s.challengerScore).toBe(0);
    expect(s.behind).toEqual([false, false, true, true]);
  });

  it('ohne Zeitlimit gibt es keinen Zeit-Zug', () => {
    const s = start(3, { seconds: 'none' });
    expect(gameModule.currentPlayers(s)).toEqual([1, 2]);
    expect(gameModule.legalMoves(s, 'system')).toEqual([]);
  });

  it('Weiter: automatisch oder durch den Herausforderer', () => {
    const auto = answer(classAnswers(start(3), [true, true]), 0, true);
    expect(gameModule.currentPlayers(auto)).toEqual(['system']);
    const lead = answer(classAnswers(start(3, { advance: 'lead' }), [true, true]), 0, true);
    expect(gameModule.currentPlayers(lead)).toEqual([0]);
    expect(gameModule.legalMoves(lead, 1)).toEqual([]);
  });
});

describe('einer-gegen-alle: wechselnder Herausforderer', () => {
  it('jede Runde ein anderer Platz; die Klasse sind die übrigen', () => {
    let s = start(3, { wechsel: 'ja', count: '5' });
    const order: number[] = [];
    while (s.phase !== 'finished') {
      const challenger = challengerOf(s);
      order.push(challenger);
      for (const seat of [0, 1, 2].filter((x) => x !== challenger)) s = answer(s, seat, true);
      s = answer(s, challenger, true);
      s = apply(s, 'system', { type: 'next' });
    }
    expect(order).toEqual([0, 1, 2, 0, 1]);
    expect(s.everChallenger).toEqual([true, true, true]);
  });
});

describe('einer-gegen-alle: Sicht und Ergebnis', () => {
  it('verbirgt Lösung, Joker-Streichung, fremde Antworten und fremde Aufholrunden', () => {
    let s = classAnswers(start(), [true, false]);
    const view = gameModule.playerView(s, 1);
    expect(view.questions[0]!.correct).toBe(-1);
    expect(view.questions[0]!.fifty).toEqual([]);
    expect(view.questions.filter((q) => q)).toHaveLength(1);
    expect(view.answers).toEqual([null, right(s), null, null]);
    expect(gameModule.playerView(s, 'spectator').answers).toEqual([null, null, null, null]);
    s = classAnswers(s, []);
    s = answer(answer(s, 3, true), 0, true);
    expect(gameModule.playerView(s, 2).behind).toEqual([false, false, true, false]);
    expect(gameModule.playerView(s, 1).behind).toEqual([false, false, false, false]);
    expect(gameModule.playerView(s, 1).questions[0]!.correct).toBe(right(s));
    expect(gameModule.playerView(s, 1).classDist).not.toBeNull();
  });

  it('gibt die Erklärung zur Frage erst mit der Auflösung in die Sicht', () => {
    let s = start();
    s = { ...s, questions: s.questions.map((q) => (q ? { ...q, info: 'Erklärung zur Lösung' } : q)) };
    for (const seat of [0, 1, 'spectator'] as const) expect(gameModule.playerView(s, seat).questions[0]!.info).toBe('');
    s = classAnswers(s, [true, false, true]);
    expect(s.phase).toBe('challenger');
    for (const seat of [0, 1, 'spectator'] as const) expect(gameModule.playerView(s, seat).questions[0]!.info).toBe('');
    s = answer(s, 0, true);
    expect(gameModule.playerView(s, 1).questions[0]!.info).toBe('Erklärung zur Lösung');
  });

  it('Herausforderer gegen Klasse: Sieg, Sieg, Unentschieden', () => {
    const finish = (classOk: boolean, challengerOk: boolean) => {
      let s = start(2, { count: '5' });
      while (s.phase !== 'finished') s = apply(answer(answer(s, 1, classOk), 0, challengerOk), 'system', { type: 'next' });
      return s;
    };
    expect(gameModule.result(finish(true, false))).toMatchObject({ kind: 'win', winners: [1] });
    expect(gameModule.result(finish(false, true))).toMatchObject({ kind: 'win', winners: [0] });
    // Beide richtig: Klasse 1 Punkt, Herausforderer 1 Punkt (Klassengröße 1 plus 0 falsche).
    const draw = finish(true, true);
    expect(draw.classScore).toBe(draw.challengerScore);
    expect(gameModule.result(draw)?.kind).toBe('draw');
  });

  it('meldet den Lernstand nur dem betroffenen Platz', () => {
    let s = gameModule.setup(3, sampleLearnOptions('choice', 14), 'lern');
    s = answer(answer(s, 1, false), 2, true);
    s = answer(s, 0, true);
    expect(classLearningReport(s, 1)).toEqual([{ row: expect.any(String), sure: false }]);
    expect(classLearningReport(s, 2)).toEqual([{ row: expect.any(String), sure: true }]);
    expect(gameModule.playerView(s, 1).learned).toHaveLength(1);
  });

  it('läuft mit 40 Plätzen', () => {
    let s = start(40, { count: '5' });
    expect(gameModule.currentPlayers(s).filter((a) => typeof a === 'number')).toHaveLength(39);
    s = classAnswers(s, new Array(39).fill(true));
    s = answer(s, 0, true);
    expect(s.classScore).toBe(39);
    expect(s.challengerScore).toBe(39);
  });
});

describe('einer-gegen-alle: Bots', () => {
  const bot = gameModule.bots![0]!;
  const ctx = (s: ClassState, seat: number, level: 'easy' | 'medium' | 'hard' = 'hard') => ({ module: gameModule, view: gameModule.playerView(s, seat), seat, level, rng: Rng.fromSeed('b', 'x'), timeBudgetMs: 100, now: Date.now });

  it('Klassen-Bot und Herausforderer-Bot ziehen erlaubte Züge', () => {
    let s = start(3);
    const m1 = bot.chooseMove(ctx(s, 1)) as ClassMove;
    expect(gameModule.isLegal!(s, 1, m1)).toBe(true);
    s = classAnswers(s, [true, true]);
    for (let i = 0; i < 4; i++) {
      const m = bot.chooseMove({ ...ctx(s, 0), rng: Rng.fromSeed('b', String(i)) }) as ClassMove;
      expect(gameModule.isLegal!(s, 0, m)).toBe(true);
    }
    s = answer(s, 0, true);
    expect(bot.chooseMove(ctx(s, 0))).toEqual({ type: 'next' });
  });

  it('kennt aus dem Katalog die Lösung und trifft auf „schwer“ meist', () => {
    let hits = 0;
    for (let i = 0; i < 20; i++) {
      const s = start(3, {}, `bot${i}`);
      const move = bot.chooseMove({ ...ctx(s, 1), rng: Rng.fromSeed('b', String(i)) }) as { option: number };
      if (move.option === right(s)) hits++;
    }
    expect(hits).toBeGreaterThanOrEqual(14);
  });
});
