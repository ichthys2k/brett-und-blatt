import { describe, expect, it } from 'vitest';
import { bingoSheets, dominoStones, questionCards, quartettCards, type LearnItem } from '../src';

const pair = (n: number): LearnItem => ({ kind: 'pair', id: `p${n}`, a: `Frage ${n}`, b: `Antwort ${n}` });
const pairs = (n: number): LearnItem[] => Array.from({ length: n }, (_, i) => pair(i));

describe('Bingo', () => {
  it('Bögen haben size² verschiedene Felder, alle Antworten sind aufrufbar', () => {
    const b = bingoSheets(pairs(20), { size: 4, cards: 5, seed: 'x' })!;
    expect(b.cards).toHaveLength(5);
    for (const card of b.cards) {
      expect(card).toHaveLength(4);
      const cells = card.flat();
      expect(cells).toHaveLength(16);
      expect(new Set(cells).size).toBe(16);
      for (const c of cells) expect(b.calls.some((x) => x.answer === c)).toBe(true);
    }
  });
  it('zu wenig Paare gibt null, gleiche Eingabe gleiche Bögen', () => {
    expect(bingoSheets(pairs(8), { size: 4 })).toBeNull();
    expect(bingoSheets(pairs(12), { seed: 'a' })).toEqual(bingoSheets(pairs(12), { seed: 'a' }));
  });
  it('doppelte Antworten werden ausgelassen', () => {
    const items = [...pairs(9), { kind: 'pair', id: 'dup', a: 'Andere Frage', b: 'Antwort 3' } as LearnItem];
    expect(bingoSheets(items, { size: 3, cards: 1 })!.cards[0]!.flat()).toHaveLength(9);
  });
});

describe('Domino', () => {
  it('die Steine ergeben eine geschlossene Kette von START bis ZIEL', () => {
    const set = dominoStones(pairs(6), { seed: 's' })!;
    expect(set.stones).toHaveLength(7);
    const byLeft = new Map(set.stones.map((s) => [s.left, s]));
    let stone = set.stones.find((s) => s.start)!;
    let steps = 1;
    while (!stone.end) {
      const answer = stone.right.replace('Frage', 'Antwort');
      stone = byLeft.get(answer)!;
      steps++;
    }
    expect(steps).toBe(7);
  });
  it('weniger als drei Paare gibt null', () => {
    expect(dominoStones(pairs(2))).toBeNull();
  });
});

describe('Fragekarten und Quartett', () => {
  it('Fragekarten nennen die Lösung als Buchstaben der richtigen Antwort', () => {
    const items: LearnItem[] = [{ kind: 'choice', id: 'c', question: 'Hauptstadt?', correct: 'Bern', wrong: ['Wien', 'Rom', 'Paris'] }];
    const [card] = questionCards(items, { seed: 'k' })!;
    expect(card!.lines).toHaveLength(4);
    const letter = card!.answer!.slice(-1);
    expect(card!.lines.find((l) => l.startsWith(letter))).toContain('Bern');
  });
  it('Quartett: nur volle Vierersätze', () => {
    const profile = (n: number, group: string): LearnItem => ({ kind: 'profile', id: `q${n}`, name: `K${n}`, group, values: [{ label: 'Stärke', value: n, unit: 'kg', higherWins: true }] });
    const items = [...[1, 2, 3, 4, 5].map((n) => profile(n, 'Tiere')), profile(9, 'Pflanzen')];
    const q = quartettCards(items)!;
    expect(q.sets).toHaveLength(1);
    expect(q.sets[0]!.cards).toHaveLength(4);
    expect(q.left).toBe(2);
    expect(quartettCards(pairs(3))).toBeNull();
  });
});
