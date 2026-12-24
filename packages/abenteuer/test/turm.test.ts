import { Rng } from '@brett-und-blatt/engine';
import { describe, expect, it } from 'vitest';
import {
  answerMatches, createTower, stepFor, standText, hasEquations, towerApplyMove, towerBotMove, towerCurrentSeats, towerLegalMoves, towerPlayerView, TOWER_GRADES, type Grade, type TowerState,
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
    expect(stepFor('24', 'div', '4', 5)?.next).toBe('6');
    expect(stepFor('25', 'div', '4', 5)).toBeNull();
    expect(stepFor('5', 'sub', '7', 5)).toBeNull();
    expect(stepFor('7/2', 'div', '2', 6)?.next).toBe('7/4');
    expect(stepFor('7/4', 'div', '2', 6)).toBeNull();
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

describe('Turm: Gleichungen', () => {
  it('formt beide Seiten um und fragt nach der neuen Zahl', () => {
    // 3x + 4 = −11
    const first = stepFor('3|4|0|-11', 'add', '-4', 7)!;
    expect([first.expected, first.next]).toEqual(['-15', '3|0|0|-15']);
    expect(first.question).toBe('3x + 4 = −11 | − 4 → 3x = ?');
    expect(stepFor(first.next, 'div', '3', 7)).toMatchObject({ expected: '-5', next: '0', solution: '3x = −15 | ÷ 3 → x = −5' });
    // Umformungen, die nicht näher ans Ziel führen, gibt es nicht.
    expect(stepFor('3|4|0|-11', 'add', '4', 7)).toBeNull();
    expect(stepFor('3|4|0|-11', 'div', '3', 7)).toBeNull();
  });

  it('holt in Klasse 8 das x auf eine Seite', () => {
    const step = stepFor('5|4|2|19', 'addx', '-2', 8)!;
    expect([step.expected, step.next]).toEqual(['3', '3|4|0|19']);
    expect(step.question).toBe('5x + 4 = 2x + 19 | − 2x → ?x + 4 = 19');
    expect(standText('5|4|2|19', 8)).toBe('5x + 4 = 2x + 19');
    expect(hasEquations(8) && !hasEquations(6)).toBe(true);
  });
});

describe('Turm: Klasse 9 und 10', () => {
  it('löst eine quadratische Gleichung über die Ergänzung', () => {
    const start = 'q|0|3|5';
    expect(standText(start, 9)).toBe('x² + 6x = 16');
    const a = stepFor(start, 'square', '0', 9)!;
    expect([a.expected, a.question]).toEqual(['25', 'x² + 6x = 16 | + Ergänzung → (x + 3)² = ?']);
    const b = stepFor(a.next, 'root', '0', 9)!;
    expect([b.expected, standText(b.next, 9)]).toEqual(['5', 'x + 3 = ±5']);
    expect(stepFor(b.next, 'add', '3', 9)).toBeNull();
    expect(stepFor(b.next, 'add', '-3', 9)).toMatchObject({ expected: '2', next: '0' });
  });

  it('löst eine Exponentialgleichung mit Teilen und Logarithmus', () => {
    const start = 'e|0|3|2|1|4';
    expect(standText(start, 10)).toBe('3 · 2ˣ⁺¹ = 48');
    const a = stepFor(start, 'div', '3', 10)!;
    expect([a.expected, standText(a.next, 10)]).toEqual(['16', '2ˣ⁺¹ = 16']);
    const b = stepFor(a.next, 'log', '0', 10)!;
    expect([b.expected, standText(b.next, 10)]).toEqual(['4', 'x + 1 = 4']);
    expect(stepFor(b.next, 'add', '-1', 10)).toMatchObject({ expected: '3', next: '0' });
  });
});

describe('Turm: Klasse 11 bis 13', () => {
  it('sucht die waagrechte Stelle einer Parabel', () => {
    const start = 'd|0|1|3|5';
    expect(standText(start, 11)).toBe('f(x) = x² − 6x + 5');
    const a = stepFor(start, 'derive', '0', 11)!;
    expect([a.expected, a.question]).toEqual(['2', 'f(x) = x² − 6x + 5 | Ableiten → f′(x) = ?x − 6']);
    expect(stepFor(a.next, 'add', '-6', 11)).toBeNull();
    const b = stepFor(a.next, 'add', '6', 11)!;
    expect([b.expected, standText(b.next, 11)]).toEqual(['6', '2x = 6']);
    expect(stepFor(b.next, 'div', '2', 11)).toMatchObject({ expected: '3', next: '0' });
  });

  it('rechnet ein bestimmtes Integral in drei Schritten', () => {
    const start = 'i|0|2|2|1|3';
    expect(standText(start, 12)).toBe('∫ von 1 bis 3: 6x² dx');
    const a = stepFor(start, 'integrate', '0', 12)!;
    expect(a.expected).toBe('2');
    const b = stepFor(a.next, 'upper', '0', 12)!;
    expect([b.expected, standText(b.next, 12)]).toEqual(['54', '54 − F(1)']);
    expect(stepFor(b.next, 'lower', '0', 12)).toMatchObject({ expected: '52', next: '0' });
  });

  it('misst die Länge eines Vielfachen eines Vektors', () => {
    const start = 'v|0|2|2|-3|6';
    expect(standText(start, 13)).toBe('|2 · (2|−3|6)|');
    const a = stepFor(start, 'squares', '0', 13)!;
    expect(a.expected).toBe('49');
    const b = stepFor(a.next, 'root', '0', 13)!;
    expect(b.expected).toBe('7');
    expect(stepFor(b.next, 'times', '3', 13)).toBeNull();
    expect(stepFor(b.next, 'times', '2', 13)).toMatchObject({ expected: '14', next: '0' });
  });
});
