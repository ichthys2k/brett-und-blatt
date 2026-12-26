import { inlineBotRunner, LocalSession, optionsForLog, Rng, resolveOptions, type Options } from '@brett-und-blatt/engine';
import { gameContractChecks, sampleLearnOptions } from '@brett-und-blatt/engine/testing';
import { describe, expect, it, test } from 'vitest';
import {
  COUNTDOWN_MS,
  DRIFT_TICK_MS,
  driftOf,
  finishPlace,
  gameModule,
  generateMathProblem,
  isCorrectAnswer,
  isPrimeNumber,
  learningReport,
  rankRacers,
  solveAnswer,
  solveMathProblem,
  type RallyDifficulty,
  type RallyTopic,
} from '../src';

/** Frisch aufgebaut: Der Countdown läuft noch, nur die Spielleitung ist am Zug. */
const fresh = (options: Options = {}, seats = 2, seed = 'test-rally') =>
  gameModule.setup(seats, resolveOptions(gameModule, options), seed);
/** Nach dem Startschuss der Spielleitung: Das Rennen läuft. */
const start = (options: Options = {}, seats = 2, seed = 'test-rally') =>
  gameModule.applyMove(fresh(options, seats, seed), 'system', { type: 'drift' }).state;

describe('Enten-Rallye – Regeln & Aufgaben-Generator', () => {
  it('löst alle generierten Aufgabentypen auch ohne gespeichertes answer-Feld exakt', () => {
    const topics: RallyTopic[] = ['basic', 'addSub', 'mulDiv', 'algebra', 'percentPrime', 'fractions', 'mix'];
    const diffs: RallyDifficulty[] = ['easy', 'medium', 'hard'];
    const rng = Rng.fromSeed('solver-check', 'math');

    for (const topic of topics) {
      for (const diff of diffs) {
        for (let i = 0; i < 20; i++) {
          const prob = generateMathProblem(rng, topic, diff, `${topic}-${diff}-${i}`);
          expect(prob.answer).not.toBeNull();
          const masked = { ...prob, answer: null, ...(prob.answerDen === undefined ? {} : { answerDen: null }) };
          expect(solveMathProblem(masked)).toBe(prob.answer);
          expect(solveAnswer(masked)).toEqual(solveAnswer(prob));
          if (prob.kind === 'prime') {
            expect(prob.options).toHaveLength(6);
            const primes = prob.options!.filter((n) => isPrimeNumber(n));
            expect(primes).toEqual([prob.answer]);
          }
        }
      }
    }
  });

  it('teilt allen Plätzen denselben Aufgabenpool in 3er-Blöcken zu und verbirgt Geheimes in playerView', () => {
    const s = start({ target: '15', topic: 'mix' }, 4, 'klassen-seed');
    expect(s.baseProblems).toHaveLength(15);

    for (let seat = 0; seat < 4; seat++) {
      const sortedIndices = [...s.racers[seat]!.order].sort((a, b) => a - b);
      expect(sortedIndices).toEqual(Array.from({ length: 15 }, (_, i) => i));
    }

    const view = gameModule.playerView(s, 0);
    expect(view.baseProblems).toEqual([]);
    expect(view.seedKey).toBe('');
    expect(view.racers[0]!.currentProblem?.answer).toBeNull();
  });

  it('wertet richtige Antworten als Schwimm-Schub und ersetzt die Aufgabe nach einem Fehler', () => {
    let s = start({ target: '10', topic: 'basic' }, 2, 'race-1');
    const firstProblem = s.racers[0]!.currentProblem!;
    const exact = solveMathProblem(firstProblem);

    // Fehlversuch von Platz 0: Zähler bleibt bei 0, Fehler steigt auf 1, Ersatz-Aufgabe erscheint
    const wrongVal = exact + 5;
    const afterWrong = gameModule.applyMove(s, 0, { type: 'answer', value: wrongVal });
    s = afterWrong.state;
    expect(afterWrong.events[0]?.type).toBe('mistake');
    expect(s.racers[0]!.solvedCount).toBe(0);
    expect(s.racers[0]!.mistakes).toBe(1);
    expect(s.racers[0]!.currentProblem?.id).not.toBe(firstProblem.id);

    // Jetzt löst Platz 0 alle 10 Aufgaben richtig und gewinnt das Rennen
    for (let step = 0; step < 10; step++) {
      const prob = s.racers[0]!.currentProblem!;
      const ans = solveMathProblem(prob);
      const res = gameModule.applyMove(s, 0, { type: 'answer', value: ans });
      s = res.state;
    }

    expect(s.racers[0]!.solvedCount).toBe(10);
    expect(s.racers[0]!.bestStreak).toBe(10);
    expect(gameModule.result(s)).toEqual({ kind: 'win', winners: [0] });
    expect(rankRacers(s)[0]?.seat).toBe(0);
  });
});

describe('Enten-Rallye – Bruchrechnen', () => {
  it('rechnet alle vier Grundrechenarten mit Brüchen richtig und gekürzt', () => {
    const p = (prompt: string) => solveAnswer({ id: 't', kind: 'fraction', prompt, options: null, answer: null, answerDen: null });
    expect(p('3/4 + 1/6')).toEqual({ value: 11, den: 12 });
    expect(p('5/6 − 1/3')).toEqual({ value: 1, den: 2 });
    expect(p('2/3 · 9/10')).toEqual({ value: 3, den: 5 });
    expect(p('4/9 : 2/3')).toEqual({ value: 2, den: 3 });
    expect(p('3 · 2/7')).toEqual({ value: 6, den: 7 });
    expect(p('1/2 + 1/2')).toEqual({ value: 1 });
  });

  it('erzeugt positive, gekürzte Ergebnisse mit allen Rechenarten; leicht addiert gleichnamige Brüche', () => {
    const rng = Rng.fromSeed('brueche', 'math');
    const ops = new Set<string>();
    for (const diff of ['easy', 'medium', 'hard'] as RallyDifficulty[]) {
      for (let i = 0; i < 200; i++) {
        const prob = generateMathProblem(rng, 'fractions', diff, `f-${i}`);
        expect(prob.kind).toBe('fraction');
        const ans = solveAnswer(prob);
        expect(ans.value).toBeGreaterThan(0);
        ops.add(/[+−·:]/.exec(prob.prompt)![0]);
        if (diff === 'easy' && /[+−]/.test(prob.prompt)) {
          const dens = [...prob.prompt.matchAll(/\/(\d+)/g)].map((m) => m[1]);
          expect(new Set(dens).size).toBe(1);
        }
      }
    }
    expect(ops).toEqual(new Set(['+', '−', '·', ':']));
  });

  it('verlangt vollständig gekürzte Antworten und lässt Nenner nur bei Brüchen zu', () => {
    let s = start({ topic: 'fractions', target: '10' }, 1, 'bruch-zug');
    const prob = s.racers[0]!.currentProblem!;
    const exact = solveAnswer(prob);
    expect(isCorrectAnswer(prob, exact)).toBe(true);
    if (exact.den) {
      expect(isCorrectAnswer(prob, { value: exact.value * 2, den: exact.den * 2 })).toBe(false);
    }
    expect(gameModule.isLegal!(s, 0, { type: 'answer', value: 1, den: 0 })).toBe(false);
    expect(gameModule.isLegal!(s, 0, { type: 'answer', value: 1, den: 1.5 })).toBe(false);
    s = gameModule.applyMove(s, 0, { type: 'answer', ...exact }).state;
    expect(s.racers[0]!.solvedCount).toBe(1);

    const basic = start({ topic: 'basic' }, 1, 'kein-bruch');
    expect(gameModule.isLegal!(basic, 0, { type: 'answer', value: 3, den: 4 })).toBe(false);
    expect(gameModule.playerView(s, 0).racers[0]!.currentProblem?.answerDen).toBeNull();
  });
});

describe('Enten-Rallye – Strömung', () => {
  it('trägt alle Enten langsam weiter, mit Serie schneller', () => {
    let s = start({ target: '10' }, 2, 'drift');
    expect(gameModule.currentPlayers(s)).toEqual([0, 1, 'system']);
    expect(gameModule.systemDelayMs!(s)).toBe(DRIFT_TICK_MS);
    expect(s.racers[1]!.distance).toBe(0);
    s = gameModule.applyMove(s, 'system', { type: 'drift' }).state;
    expect(s.ticks).toBe(2);
    expect(gameModule.systemDelayMs!(s)).toBe(DRIFT_TICK_MS);
    const slow = s.racers[1]!.distance;
    expect(slow).toBeGreaterThan(0);

    // Platz 0 antwortet zweimal richtig: Schub plus schnellere Strömung.
    for (let i = 0; i < 2; i++) {
      s = gameModule.applyMove(s, 0, { type: 'answer', value: solveMathProblem(s.racers[0]!.currentProblem!) }).state;
    }
    const before = s.racers[0]!.distance;
    expect(before).toBe(slow + 200);
    s = gameModule.applyMove(s, 'system', { type: 'drift' }).state;
    expect(s.racers[0]!.distance - before).toBe(driftOf(s.racers[0]!));
    expect(driftOf(s.racers[0]!)).toBeGreaterThan(driftOf(s.racers[1]!));
  });

  it('nimmt während des Countdowns keine Antworten an; der erste Zug der Spielleitung gibt das Rennen frei', () => {
    const s = fresh({ target: '10' }, 2, 'countdown');
    expect(gameModule.currentPlayers(s)).toEqual(['system']);
    expect(gameModule.systemDelayMs!(s)).toBe(COUNTDOWN_MS);
    const answer = { type: 'answer' as const, value: solveMathProblem(s.racers[0]!.currentProblem!) };
    expect(gameModule.legalMoves(s, 0)).toEqual([]);
    expect(gameModule.isLegal!(s, 0, answer)).toBe(false);
    expect(() => gameModule.applyMove(s, 0, answer)).toThrow();
    const { state, events } = gameModule.applyMove(s, 'system', { type: 'drift' });
    expect(events).toEqual([{ type: 'started' }]);
    expect(state.ticks).toBe(1);
    expect(state.racers.every((r) => r.distance === 0)).toBe(true);
    expect(gameModule.isLegal!(state, 0, answer)).toBe(true);
  });

  it('vorher begonnene Partien (ohne die verborgene Option) laufen ohne Startschuss weiter', () => {
    const s = gameModule.setup(2, resolveOptions(gameModule, { ...gameModule.savedOptions, target: '10' }), 'alt');
    expect(gameModule.currentPlayers(s)).toEqual([0, 1, 'system']);
    expect(gameModule.systemDelayMs!(s)).toBe(COUNTDOWN_MS + DRIFT_TICK_MS);
    expect(gameModule.isLegal!(s, 0, { type: 'answer', value: solveMathProblem(s.racers[0]!.currentProblem!) })).toBe(true);
    const after = gameModule.applyMove(s, 'system', { type: 'drift' }).state;
    expect(after.racers[1]!.distance).toBeGreaterThan(0);
  });

  it('bringt auch ohne Antworten eine Ente ins Ziel', () => {
    let s = start({ target: '10' }, 2, 'drift-only');
    s.racers[1]!.distance = 999;
    const { state, events } = gameModule.applyMove(s, 'system', { type: 'drift' });
    expect(events).toEqual([{ type: 'arrived', seat: 1 }]);
    expect(gameModule.result(state)).toEqual({ kind: 'win', winners: [1] });
    expect(rankRacers(state)[0]?.seat).toBe(1);
    expect(gameModule.currentPlayers(state)).toEqual([]);
  });

  it('die Spielleitung lässt die Strömung im Takt wirken, Antworten dazwischen gehen', () => {
    let now = 0;
    const session = new LocalSession(
      gameModule,
      { gameId: 'duck-rally', seed: 'takt', options: { target: '10' }, seats: [{ kind: 'human', name: 'A' }], time: { kind: 'none' } },
      { botRunner: inlineBotRunner([gameModule]), now: () => now },
    );
    expect(session.nextDeadline()).toBe(COUNTDOWN_MS);
    // Vor dem Startschuss zählt keine Antwort.
    expect(session.submit(0, { type: 'answer', value: solveMathProblem(session.state.racers[0]!.currentProblem!) })).toBe(false);
    now = COUNTDOWN_MS;
    session.tick();
    expect(session.state.ticks).toBe(1);
    // Eine Antwort verschiebt den nächsten Takt nicht.
    expect(session.submit(0, { type: 'answer', value: solveMathProblem(session.state.racers[0]!.currentProblem!) })).toBe(true);
    expect(session.nextDeadline()).toBe(COUNTDOWN_MS + DRIFT_TICK_MS);
    now = COUNTDOWN_MS + DRIFT_TICK_MS;
    session.tick();
    expect(session.state.ticks).toBe(2);
    expect(session.nextDeadline()).toBe(COUNTDOWN_MS + 2 * DRIFT_TICK_MS);
    // Pause hält die Strömung an, danach geht es mit einem neuen Takt weiter.
    session.pause();
    expect(session.nextDeadline()).toBeNull();
    now += 10_000;
    session.tick();
    expect(session.state.ticks).toBe(2);
    session.resume();
    expect(session.nextDeadline()).toBe(now + DRIFT_TICK_MS);
    // Der Wecker übersteht einen Schnappschuss (Server schläft zwischendurch).
    const restored = LocalSession.restore(gameModule, session.snapshot(), { botRunner: inlineBotRunner([gameModule]), now: () => now }, { resumeClocks: true });
    expect(restored.nextDeadline()).toBe(now + DRIFT_TICK_MS);
    session.dispose();
    restored.dispose();
  });
});

describe('Enten-Rallye – Vertrag', () => {
  for (const check of gameContractChecks(gameModule, { seatCounts: [1, 4], randomGames: 16, extraOptionSets: [sampleLearnOptions('choice', 12), { scoring: 'shared', classGoal: '40' }] })) {
    test(check.name, check.run, 60_000);
  }
});

describe('Enten-Rallye – eigener Lernstoff (#1139)', () => {
  const own = sampleLearnOptions('choice', 12, { target: '10' });
  const learnStart = (seats = 2, seed = 'lern-seed') => start(own, seats, seed);
  const answerOf = (state: ReturnType<typeof learnStart>, seat: number, ok: boolean) => {
    const p = state.racers[seat]!.currentProblem!;
    return { type: 'answer' as const, value: ok ? (p.answer as number) : ((p.answer as number) + 1) % p.choices!.length };
  };

  it('macht aus dem Stoff Auswahlfragen mit 4 Antworten; die Lösung steht nur im Spielstand', () => {
    const state = learnStart();
    expect(state.own).toBe('Probestoff');
    const p = state.racers[0]!.currentProblem!;
    expect(p.kind).toBe('quiz');
    expect(p.choices).toHaveLength(4);
    expect(p.choices![p.answer as number]).toMatch(/^Richtig /);
    const view = gameModule.playerView(state, 0);
    expect(view.racers[0]!.currentProblem!.answer).toBeNull();
    expect(view.learnPool).toEqual([]);
    expect(view.baseProblems).toEqual([]);
  });

  it('richtige Antwort schiebt die Ente, falsche bringt eine andere Frage; beides geht an den Karteikasten', () => {
    let state = learnStart();
    const first = state.racers[0]!.currentProblem!;
    state = gameModule.applyMove(state, 0, answerOf(state, 0, false)).state;
    const retry = state.racers[0]!.currentProblem!;
    expect(retry.kind).toBe('quiz');
    expect(retry.row).not.toBe(first.row);
    expect(state.racers[0]!.mistakes).toBe(1);
    state = gameModule.applyMove(state, 0, answerOf(state, 0, true)).state;
    expect(state.racers[0]!.solvedCount).toBe(1);
    expect(learningReport(state, 0)).toEqual([
      { row: first.row, sure: false },
      { row: retry.row, sure: true },
    ]);
    expect(learningReport(state, 1)).toEqual([]);
  });

  it('nur Antworten aus der Auswahl sind erlaubt', () => {
    const state = learnStart();
    expect(gameModule.isLegal!(state, 0, { type: 'answer', value: 4 })).toBe(false);
    expect(gameModule.isLegal!(state, 0, { type: 'answer', value: -1 })).toBe(false);
    expect(gameModule.isLegal!(state, 0, { type: 'answer', value: 3 })).toBe(true);
  });

  it('zu wenig Stoff fällt auf Rechenaufgaben zurück', () => {
    const state = start(sampleLearnOptions('choice', 5));
    expect(state.own).toBeUndefined();
    expect(state.racers[0]!.currentProblem!.kind).not.toBe('quiz');
  });

  it('ein Bot spielt eine ganze Strecke (Trefferquote je Stufe, Lösung nie in der Sicht)', () => {
    let state = learnStart(2, 'bot-seed');
    const rng = Rng.fromSeed('bot', 'x');
    for (let i = 0; i < 3000 && !gameModule.result(state); i++) {
      if (!state.racers[0]!.currentProblem) break;
      const view = gameModule.playerView(state, 0);
      const move = gameModule.bots![0]!.chooseMove({ module: gameModule, view, seat: 0, level: 'hard', rng, timeBudgetMs: 10, now: () => 0 });
      state = gameModule.applyMove(state, 0, move).state;
      if (gameModule.result(state)) break;
      state = gameModule.applyMove(state, 'system', { type: 'drift' }).state;
    }
    expect(state.racers[0]!.solvedCount).toBeGreaterThan(0);
  });

  it('die Trefferquote der Bots steigt mit der Stufe', () => {
    const rate = (level: 'easy' | 'medium' | 'hard') => {
      let right = 0;
      let total = 0;
      for (let g = 0; g < 200; g++) {
        let state = learnStart(2, `quote-${level}-${g}`);
        const rng = Rng.fromSeed('bot', `${level}-${g}`);
        const view = gameModule.playerView(state, 0);
        const move = gameModule.bots![0]!.chooseMove({ module: gameModule, view, seat: 0, level, rng, timeBudgetMs: 10, now: () => 0 });
        expect(move.type).toBe('quizBot');
        const before = state.racers[0]!.solvedCount;
        state = gameModule.applyMove(state, 0, move).state;
        total++;
        if (state.racers[0]!.solvedCount > before) right++;
      }
      return right / total;
    };
    const [easy, medium, hard] = [rate('easy'), rate('medium'), rate('hard')];
    expect(easy).toBeGreaterThan(0.4);
    expect(easy).toBeLessThan(medium);
    expect(medium).toBeLessThan(hard);
    expect(hard).toBeGreaterThan(0.85);
  });
});

describe('duck-rally: Lernstand je Aufgabenart (#1131)', () => {
  it('ohne eigenen Stoff meldet sie die Aufgabenart als guid-Zeile, Gut nur ohne Fehler', () => {
    let s = start({ topic: 'fractions' }, 1, 'art');
    s = gameModule.applyMove(s, 0, { type: 'answer', ...solveAnswer(s.racers[0]!.currentProblem!) }).state;
    expect(learningReport(s, 0)).toEqual([{ row: 'guid:bub:mathe:art-brueche', sure: true }]);
    s = gameModule.applyMove(s, 0, { type: 'answer', value: 99_999 }).state;
    expect(learningReport(s, 0)).toEqual([{ row: 'guid:bub:mathe:art-brueche', sure: false }]);
  });
});

describe('Zieleinlauf im selben Takt', () => {
  /** Alle drei Enten stehen kurz vor dem Ziel; `short` sagt je Platz, wie viel noch fehlt. */
  function before(short: number[], options: Options = {}) {
    const s = start(options, 3, 'ziel');
    const goal = s.target * 100;
    return { ...s, racers: s.racers.map((r, seat) => ({ ...r, distance: goal - short[seat]! })) };
  }
  const drift = (s: ReturnType<typeof before>) => gameModule.applyMove(s, 'system', { type: 'drift' }).state;

  it('reiht nach der Strecke über das Ziel hinaus', () => {
    const s = drift(before([3, 1, 2]));
    expect(s.finishOrder).toEqual([1, 2, 0]);
    expect(gameModule.result(s)).toMatchObject({ kind: 'win', winners: [1] });
    expect([0, 1, 2].map((seat) => finishPlace(s, seat))).toEqual([3, 1, 2]);
  });

  it('teilt den Platz bei gleicher Strecke', () => {
    const s = drift(before([2, 1, 1]));
    expect(gameModule.result(s)).toMatchObject({ kind: 'win', winners: [1, 2] });
    expect([0, 1, 2].map((seat) => finishPlace(s, seat))).toEqual([3, 1, 1]);
  });

  it('Optionen ohne das neue Feld in einer begonnenen Partie: die Platznummer entscheidet', () => {
    const saved = { startGate: 'on' };
    const options = optionsForLog(gameModule, saved, 1);
    expect(options.finishTie).toBe('seat');
    const s = drift(before([3, 1, 1], options));
    expect(s.finishOrder).toEqual([0, 1, 2]);
    expect(s.tiedFinish).toBeUndefined();
    expect(gameModule.result(s)).toMatchObject({ kind: 'win', winners: [0] });
    expect(optionsForLog(gameModule, saved, 0).finishTie).toBe('distance');
  });
});
