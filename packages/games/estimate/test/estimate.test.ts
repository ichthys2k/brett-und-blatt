import { LocalSession, Rng, inlineBotRunner, resolveOptions, roundLearningReport, type EstimateItem } from '@brett-und-blatt/engine';
import { gameContractChecks, sampleLearnOptions } from '@brett-und-blatt/engine/testing';
import { describe, expect, it, test } from 'vitest';
import { gameModule, scoreEstimate } from '../src';
import { estimateQuestionsFromLearn } from '../src/rules';

describe('estimate: allgemeine Prüfungen', () => {
  for (const check of gameContractChecks(gameModule, { randomGames: 8, extraOptionSets: [sampleLearnOptions('estimate', 8)] })) test(check.name, check.run, 120_000);
});

describe('estimate: Regeln', () => {
  it('wertet Nähe und genaue Treffer', () => {
    expect(scoreEstimate(100, [100, 95, 80, 10, null])).toEqual([15, 5, 2, 0, 0]);
    expect(scoreEstimate(100, [90, 110, 50])).toEqual([10, 10, 0]);
  });

  it('verbirgt Lösung und fremde Antworten bis zur Auflösung', () => {
    let s = gameModule.setup(3, {}, 's');
    expect(gameModule.playerView(s, 0).questions[0]!.answer).toBeNull();
    expect(gameModule.playerView(s, 0).questions[1]).toBeNull();
    const a = s.questions[0]!.min;
    s = gameModule.applyMove(s, 1, { type: 'answer', answer: a }).state;
    expect(gameModule.playerView(s, 0).answers[1]).toBeNull();
    expect(gameModule.playerView(s, 1).answers[1]).toBe(a);
    expect(gameModule.currentPlayers(s)).toEqual([0, 2, 'system']);
  });

  it('löst auf, sobald alle abgegeben haben, und geht zur nächsten Frage', () => {
    let s = gameModule.setup(2, { count: '5' }, 's');
    const q = s.questions[0]!;
    s = gameModule.applyMove(s, 0, { type: 'answer', answer: q.answer! }).state;
    s = gameModule.applyMove(s, 1, { type: 'answer', answer: q.min }).state;
    expect(s.phase).toBe('reveal');
    expect(s.scores[0]).toBeGreaterThanOrEqual(15);
    expect(gameModule.playerView(s, 1).questions[0]!.answer).toBe(q.answer);
    s = gameModule.applyMove(s, 'system', { type: 'next' }).state;
    expect(s.round).toBe(1);
    expect(s.phase).toBe('answer');
  });

  it('der Zeitablauf löst auch ohne alle Antworten auf', () => {
    let s = gameModule.setup(3, {}, 's');
    expect(gameModule.systemDelayMs!(s)).toBe(30_000);
    s = gameModule.applyMove(s, 'system', { type: 'close' }).state;
    expect(s.phase).toBe('reveal');
    expect(s.scores).toEqual([0, 0, 0]);
  });

  it('Spielleitung: Sind alle früher fertig, läuft die Auflösung mit ihrer eigenen Dauer', () => {
    let now = 0;
    const session = new LocalSession(
      gameModule,
      { gameId: 'estimate', seed: 'takt', options: {}, seats: [{ kind: 'human', name: 'A' }, { kind: 'human', name: 'B' }], time: { kind: 'none' } },
      { botRunner: inlineBotRunner([gameModule]), now: () => now },
    );
    expect(session.nextDeadline()).toBe(30_000);
    now = 2000;
    const answer = session.state.questions[0]!.min;
    session.submit(0, { type: 'answer', answer });
    // Eine einzelne Antwort verschiebt die Zeit nicht.
    expect(session.nextDeadline()).toBe(30_000);
    session.submit(1, { type: 'answer', answer });
    expect(session.state.phase).toBe('reveal');
    expect(session.nextDeadline()).toBe(2000 + 9000);
    now = 11_000;
    session.tick();
    expect(session.state.round).toBe(1);
    expect(session.nextDeadline()).toBe(11_000 + 30_000);
    session.dispose?.();
  });

  it('auf Wunsch tippt Platz 1 „Weiter“', () => {
    let s = gameModule.setup(1, { advance: 'lead', seconds: 'none' }, 's');
    expect(gameModule.currentPlayers(s)).toEqual([0]);
    s = gameModule.applyMove(s, 0, { type: 'answer', answer: s.questions[0]!.min }).state;
    expect(gameModule.currentPlayers(s)).toEqual([0]);
    expect(gameModule.legalMoves(s, 'system')).toEqual([]);
    s = gameModule.applyMove(s, 0, { type: 'next' }).state;
    expect(s.round).toBe(1);
  });

  it('lehnt Antworten außerhalb des Bereichs ab und endet mit Siegern', () => {
    let s = gameModule.setup(2, { count: '5' }, 's');
    const q = s.questions[0]!;
    expect(gameModule.isLegal!(s, 0, { type: 'answer', answer: q.max + 1 })).toBe(false);
    expect(gameModule.isLegal!(s, 0, { type: 'answer', answer: 1.5 })).toBe(false);
    for (let i = 0; i < 5; i++) {
      s = gameModule.applyMove(s, 'system', { type: 'close' }).state;
      s = gameModule.applyMove(s, 'system', { type: 'next' }).state;
    }
    expect(gameModule.result(s)).toEqual({ kind: 'win', winners: [0, 1] });
  });

  it('der Bot trifft auf schwer näher als auf leicht', () => {
    const bot = gameModule.bots[0]!;
    const s = gameModule.setup(1, { pack: 'mathe' }, 's');
    const q = s.questions[0]!;
    const off = (level: 'easy' | 'hard') => {
      let sum = 0;
      for (let i = 0; i < 200; i++) {
        const move = bot.chooseMove({ module: gameModule, view: gameModule.playerView(s, 0), seat: 0, level, rng: Rng.fromSeed(`b${i}`), timeBudgetMs: 10, now: () => 0 });
        if (move.type === 'answer') sum += Math.abs(move.answer - q.answer!);
      }
      return sum;
    };
    expect(off('hard')).toBeLessThan(off('easy'));
  });
});

describe('Eigener Lernstoff (#793)', () => {
  it('stellt die eigenen Schätzfragen und meldet, wer nah genug lag', () => {
    const options = resolveOptions(gameModule, sampleLearnOptions('estimate', 6, { count: '5' }));
    let state = gameModule.setup(2, options, 'eigen');
    expect(state.questions).toHaveLength(5);
    expect(state.questions.every((q) => q!.id.startsWith('lern:'))).toBe(true);
    const truth = state.questions[0]!.answer!;
    state = gameModule.applyMove(state, 0, { type: 'answer', answer: truth }).state;
    state = gameModule.applyMove(state, 1, { type: 'answer', answer: state.questions[0]!.max }).state;
    const report = roundLearningReport(gameModule.playerView(state, 0), 0);
    expect(report).toEqual([{ row: expect.stringMatching(/^n-/), sure: true }]);
    expect(roundLearningReport(gameModule.playerView(state, 1), 1)[0]!.sure).toBe(false);
  });

  it('ohne vorgegebene Spanne lässt sich aus den Grenzen nicht auf die Lösung zurückrechnen', () => {
    const items: EstimateItem[] = [61, 1789, 7, 0.75, -40].map((value, i) => ({ id: `e${i}`, kind: 'estimate', question: `Frage ${i}`, value, unit: '' }));
    const seen = new Map<string, Set<string>>();
    for (let i = 0; i < 12; i++) {
      for (const q of estimateQuestionsFromLearn(items, Rng.fromSeed(`spanne-${i}`))) {
        const v = q.answer!;
        expect(q.min).toBeLessThanOrEqual(v);
        expect(q.max).toBeGreaterThanOrEqual(v);
        // Mindestens der frühere Bereich (bis zum Doppelten bzw. Lösung + 10), damit ältere Antworten gültig bleiben.
        expect(q.max).toBeGreaterThanOrEqual(Math.max(v * 2, v + 10));
        expect(q.min).toBeLessThanOrEqual(v < 0 ? v * 2 : 0);
        if (!seen.has(q.id)) seen.set(q.id, new Set());
        seen.get(q.id)!.add(`${q.min}:${q.max}`);
      }
    }
    // Dieselbe Lösung ergibt je Partie andere Grenzen.
    for (const ranges of seen.values()) expect(ranges.size).toBeGreaterThan(3);
  });

  it('eine vorgegebene Spanne bleibt unverändert', () => {
    const [q] = estimateQuestionsFromLearn([{ id: 'a', kind: 'estimate', question: 'Wie viele?', value: 12, unit: '', min: 5, max: 50 }], Rng.fromSeed('fest'));
    expect([q!.min, q!.max]).toEqual([5, 50]);
  });
});
