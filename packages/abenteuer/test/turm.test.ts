import { Rng } from '@brett-und-blatt/engine';
import { describe, expect, it } from 'vitest';
import {
  answerMatches, applyOp, createTower, towerApplyMove, towerBotMove, towerCurrentSeats, towerLegalMoves, towerPlayerView, TOWER_GRADES, type Grade, type TowerState,
} from '../src';

function start(grades: Grade[], seed: string): TowerState {
  let state = createTower(grades.length, seed);
  grades.forEach((grade, seat) => (state = towerApplyMove(state, seat, { type: 'grade', grade }).state));
  return state;
}

function finish(state: TowerState, skill: number, seed: string): TowerState {
  const rng = Rng.fromSeed(seed);
  for (let step = 0; !state.outcome; step++) {
    const seat = towerCurrentSeats(state)[0]!;
    state = towerApplyMove(state, seat, towerBotMove(towerPlayerView(state, seat), skill, rng)).state;
    expect(step).toBeLessThan(3000);
  }
  return state;
}

describe('Turm der Eule', () => {
  it('rechnet Karten exakt und lässt nur aufgehende Rechnungen zu', () => {
    expect(applyOp('24', 'div', '4', 5)).toBe('6');
    expect(applyOp('25', 'div', '4', 5)).toBeNull();
    expect(applyOp('5', 'sub', '7', 5)).toBeNull();
    expect(applyOp('7/2', 'div', '2', 6)).toBe('7/4');
    expect(applyOp('7/4', 'div', '2', 6)).toBeNull();
    expect(answerMatches('1,75', '7/4')).toBe(true);
    expect(answerMatches('?', '7/4')).toBe(false);
  });

  it('wirkt nur bei richtigem Ergebnis, kostet aber immer', () => {
    const state = start([5], 'rechnen');
    const move = towerLegalMoves(state, 0).find((m) => m.type === 'feather' && m.amount === '1')!;
    if (state.phase.kind !== 'fight' || move.type !== 'feather') throw new Error('Kein Kampf.');
    const number = state.phase.fight.foes[0]!.numbers[0]!;
    const wrong = towerApplyMove(state, 0, { ...move, answer: number }).state;
    const right = towerApplyMove(state, 0, { ...move, answer: String(Number(number) - 1) }).state;
    if (wrong.phase.kind !== 'fight' || right.phase.kind !== 'fight') throw new Error('Kein Kampf.');
    expect(wrong.phase.fight.foes[0]!.numbers[0]).toBe(number);
    expect(wrong.phase.fight.fighters[0]!.last!.ok).toBe(false);
    expect(right.phase.fight.foes[0]!.numbers[0]).toBe(String(Number(number) - 1));
    expect(wrong.phase.fight.fighters[0]!.energy).toBe(right.phase.fight.fighters[0]!.energy);
  });

  it('gibt jeder Person Zahlen ihrer Klasse', () => {
    const state = start([5, 6], 'klassen');
    if (state.phase.kind !== 'fight') throw new Error('Kein Kampf.');
    const [five, six] = state.phase.fight.foes[0]!.numbers;
    expect(Number(five)).toBeGreaterThan(30);
    expect(Number(six!.split('/')[0]) / Number(six!.split('/')[1] ?? 1)).toBeLessThan(20);
  });

  it.each([[[5]], [[6]], [[5, 6]], [[5, 5, 6, 6]]] as Grade[][][])('ist mit %j zu Ende spielbar und meist zu schaffen', (grades) => {
    let won = 0;
    for (let i = 0; i < 60; i++) if (finish(start(grades, `lauf-${i}`), 0.9, `bot-${i}`).outcome === 'won') won++;
    console.log(grades.join('+'), `${won}/60`);
    expect(won).toBeGreaterThan(20);
  });
});

describe('Turm: alle Klassen', () => {
  it('führt in jeder Klasse mit richtigem Rechnen bis zur Spitze', () => {
    for (const grade of TOWER_GRADES) {
      let state = towerApplyMove(createTower(1, `klasse-${grade}`), 0, { type: 'grade', grade }).state;
      const rng = Rng.fromSeed(`bot-${grade}`);
      for (let step = 0; !state.outcome && step < 2000; step++) state = towerApplyMove(state, 0, towerBotMove(towerPlayerView(state, 0), 1, rng)).state;
      expect(state.outcome, `Klasse ${grade}`).toBe('won');
    }
  });
});
