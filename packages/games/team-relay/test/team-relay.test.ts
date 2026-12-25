import { randomGroups, Rng, type ChoiceItem } from '@brett-und-blatt/engine';
import { gameContractChecks, sampleLearnOptions } from '@brett-und-blatt/engine/testing';
import { describe, expect, it, test } from 'vitest';
import { dealAnswers, gameModule, relayLearningReport, relayQuestionsFromLearn, type RelayMove, type RelayState } from '../src';

const { min, max } = gameModule.info.players;

describe('team-relay: allgemeine Prüfungen', () => {
  for (const check of gameContractChecks(gameModule, { randomGames: 6, extraOptionSets: [sampleLearnOptions('choice', 14)] })) test(check.name, check.run, 180_000);
});

/** Der Spielstand mit Lösung: nur die Prüfungen dürfen ihn kennen. */
const solved = (seats: number, opts = {}, seed = 'x'): RelayState => gameModule.setup(seats, opts, seed);

function answer(state: RelayState, group: number, right: boolean): RelayState {
  const g = state.groups[group]!;
  const q = state.pool[g.order[g.step]!]!;
  const seat = g.members.find((m) => state.deal[m]!.includes(q.correct) === right) ?? g.members.find((m) => state.deal[m]!.some((o) => o !== q.correct))!;
  const option = right ? q.correct : state.deal[seat]!.find((o) => o !== q.correct)!;
  return gameModule.applyMove(state, seat, { type: 'pick', option }).state;
}
const next = (state: RelayState, group: number): RelayState => gameModule.applyMove(state, state.groups[group]!.members[0]!, { type: 'next' }).state;

describe('team-relay: Teamwahl', () => {
  it('teilt 6 bis 30 Plätze in Gruppen zu drei oder vier', () => {
    for (let seats = min; seats <= max; seats++) {
      const rng = Rng.fromSeed('t', String(seats));
      const groupOf = randomGroups(seats, 4, () => rng.next());
      const sizes = Array.from({ length: Math.max(...groupOf) + 1 }, (_, g) => groupOf.filter((x) => x === g).length);
      expect(Math.min(...sizes), `${seats} Plätze`).toBeGreaterThanOrEqual(3);
      expect(Math.max(...sizes), `${seats} Plätze`).toBeLessThanOrEqual(4);
    }
  });

  it('mischt je Partie neu, aber bei gleichem Seed gleich', () => {
    expect(solved(12, {}, 'a').groupOf).toEqual(solved(12, {}, 'a').groupOf);
    expect(solved(12, {}, 'a').groupOf).not.toEqual(solved(12, {}, 'b').groupOf);
  });

  it('verteilt vier Antworten auf drei und vier Plätze ohne Rest', () => {
    for (const members of [3, 4]) {
      const hands = dealAnswers(members, Rng.fromSeed('d', 'x'));
      expect(hands.flat().sort()).toEqual([0, 1, 2, 3]);
      expect(hands.every((h) => h.length >= 1 && h.length <= 2)).toBe(true);
    }
  });
});

describe('team-relay: Regeln', () => {
  it('lässt nur eigene Antworten wählen und verbirgt fremde', () => {
    const s = solved(8);
    const g = s.groups[0]!;
    const [a, b] = g.members as [number, number];
    const foreign = s.deal[b]![0]!;
    expect(gameModule.isLegal!(s, a, { type: 'pick', option: foreign })).toBe(s.deal[a]!.includes(foreign));
    const view = gameModule.playerView(s, a);
    expect(view.deal[b]).toBeNull();
    const q = view.pool.find((x) => x)!;
    expect(q.correct).toBe(-1);
    expect(q.options.filter((o) => o !== null)).toHaveLength(s.deal[a]!.length);
    expect(view.pool.filter((x) => x)).toHaveLength(1);
    expect(gameModule.playerView(s, 'spectator').pool.every((x) => x === null)).toBe(true);
  });

  it('richtig verlängert die Serie, falsch setzt sie auf null', () => {
    let s = solved(6);
    s = answer(s, 0, true);
    expect(s.groups[0]!.streak).toBe(1);
    expect(gameModule.legalMoves(s, s.groups[0]!.members[0]!)).toEqual([{ type: 'next' }]);
    s = next(s, 0);
    s = answer(s, 0, true);
    expect(s.groups[0]!.streak).toBe(2);
    s = next(s, 0);
    s = answer(s, 0, false);
    expect(s.groups[0]!.streak).toBe(0);
    expect(s.groups[0]!.best).toBe(2);
    expect(s.groups[1]!.streak).toBe(0);
  });

  it('zeigt die Lösung erst nach der Antwort', () => {
    let s = solved(6);
    const seat = s.groups[0]!.members[0]!;
    s = answer(s, 0, true);
    const q = gameModule.playerView(s, seat).pool.find((x) => x)!;
    expect(q.correct).toBeGreaterThanOrEqual(0);
    expect(q.options.every((o) => o !== null)).toBe(true);
    // Die andere Gruppe sieht nichts davon.
    expect(gameModule.playerView(s, s.groups[1]!.members[0]!).pool.find((x) => x)!.correct).toBe(-1);
  });

  it('gibt die Erklärung zur Frage erst nach der Antwort in die Sicht', () => {
    let s = solved(6);
    s = { ...s, pool: s.pool.map((q) => (q ? { ...q, info: 'Erklärung zur Lösung' } : q)) };
    const seat = s.groups[0]!.members[0]!;
    expect(gameModule.playerView(s, seat).pool.find((x) => x)!.info).toBe('');
    s = answer(s, 0, true);
    expect(gameModule.playerView(s, seat).pool.find((x) => x)!.info).toBe('Erklärung zur Lösung');
    expect(gameModule.playerView(s, s.groups[1]!.members[0]!).pool.find((x) => x)!.info).toBe('');
  });

  it('zeigt von fremden Gruppen nur den Fortschritt, nicht Fragenfolge und gewählte Antwort', () => {
    let s = solved(8);
    s = answer(s, 0, false);
    const own = gameModule.playerView(s, s.groups[0]!.members[0]!);
    expect(own.groups[0]).toEqual(s.groups[0]);
    for (const viewer of [s.groups[1]!.members[0]!, 'spectator'] as const) {
      const other = gameModule.playerView(s, viewer).groups[0]!;
      expect(other.order).toHaveLength(s.groups[0]!.order.length);
      expect(other.order.every((i) => i === -1)).toBe(true);
      expect(other.pick).toEqual({ seat: s.groups[0]!.pick!.seat, option: -1, ok: false });
      expect(other.wrong).toBe(1);
    }
  });

  it('die Gruppe, die zuerst die Zielserie erreicht, gewinnt mit allen Mitgliedern', () => {
    let s = solved(10, { goal: '8' }, 'win');
    for (let i = 0; i < 8; i++) {
      s = answer(s, 1, true);
      if (s.over) break;
      s = next(s, 1);
    }
    expect(s.over).toBe(true);
    expect(gameModule.result(s)).toEqual({ kind: 'win', winners: [...s.groups[1]!.members].sort((a, b) => a - b) });
    expect(gameModule.currentPlayers(s)).toEqual([]);
  });

  it('nach allen Fragen gewinnt die beste Serie', () => {
    let s = solved(6, { goal: '16', count: '20' }, 'ende');
    const total = s.groups[0]!.order.length;
    for (let i = 0; i < total; i++) {
      s = answer(s, 0, i % 5 !== 4);
      s = next(s, 0);
      s = answer(s, 1, i % 2 === 0);
      s = next(s, 1);
    }
    expect(s.over).toBe(true);
    expect(s.winner).toBeNull();
    expect(gameModule.result(s)).toEqual({ kind: 'win', winners: [...s.groups[0]!.members].sort((a, b) => a - b) });
  });
});

describe('team-relay: eigener Stoff', () => {
  const item = (i: number, wrong: string[]): ChoiceItem => ({ kind: 'choice', id: `n-${i}`, question: `Frage ${i}?`, correct: `R${i}`, wrong });

  it('nimmt nur Fragen mit vier verschiedenen Antworten', () => {
    const items = [item(1, ['a', 'b', 'c']), item(2, ['a', 'a', 'b']), item(3, ['a', 'b'])];
    const qs = relayQuestionsFromLearn(items, Rng.fromSeed('q', 'x'));
    expect(qs.map((q) => q.row)).toEqual(['n-1']);
    expect(qs[0]!.options[qs[0]!.correct]).toBe('R1');
  });

  it('meldet den Lernstand an alle Mitglieder der Gruppe', () => {
    let s = gameModule.setup(6, sampleLearnOptions('choice', 14), 'lern');
    s = answer(s, 0, true);
    for (const seat of s.groups[0]!.members) expect(relayLearningReport(s, seat)).toHaveLength(1);
    expect(relayLearningReport(s, s.groups[1]!.members[0]!)).toEqual([]);
    expect(s.pool.length).toBe(14);
  });
});

it('Bots nehmen „Weiter“ und raten sonst aus ihren Antworten', () => {
  const bot = gameModule.bots![0]!;
  let s = solved(6);
  const seat = s.groups[0]!.members[0]!;
  const move = bot.chooseMove({ module: gameModule, view: gameModule.playerView(s, seat), seat, level: 'easy', rng: Rng.fromSeed('b', 'x'), timeBudgetMs: 100, now: Date.now }) as RelayMove;
  expect(move.type).toBe('pick');
  expect(gameModule.isLegal!(s, seat, move)).toBe(true);
  s = answer(s, 0, true);
  expect(bot.chooseMove({ module: gameModule, view: gameModule.playerView(s, seat), seat, level: 'easy', rng: Rng.fromSeed('b', 'x'), timeBudgetMs: 100, now: Date.now })).toEqual({ type: 'next' });
});
