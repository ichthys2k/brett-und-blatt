import { Rng } from '@brett-und-blatt/engine';
import { describe, expect, it } from 'vitest';
import {
  checkAnswer,
  choices,
  compareTask,
  COMPARE_KINDS,
  convertTask,
  decimalText,
  divide,
  figureTask,
  frac,
  gridTask,
  isPeriodic,
  isQuartet,
  memoryDeck,
  parseNumber,
  percentText,
  quartetDeck,
  same,
} from '../src/lib/prozent';

const levels = ['leicht', 'schwer'] as const;
const rngs = Array.from({ length: 200 }, (_, i) => i + 1).map((seed) => () => Rng.fromSeed(String(seed)));

describe('Dezimalzahlen und Prozente', () => {
  it('schreibt mit Komma und Periode', () => {
    expect(decimalText(frac(1, 4))).toBe('0,25');
    expect(decimalText(frac(1, 3))).toBe('0,(3)');
    expect(decimalText(frac(1, 6))).toBe('0,1(6)');
    expect(decimalText(frac(2, 11))).toBe('0,(18)');
    expect(percentText(frac(1, 3))).toBe('33,(3) %');
    expect(percentText(frac(3, 8))).toBe('37,5 %');
    expect(divide(1, 6)).toMatchObject({ digits: [1, 6], rests: [1, 4], repeat: 1 });
  });

  it('liest jede eigene Schreibweise genau zurück', () => {
    for (let d = 2; d <= 16; d++)
      for (let n = 1; n < d; n++) expect(same(parseNumber(decimalText(frac(n, d)))!.value, frac(n, d))).toBe(true);
    expect(parseNumber('2/8')).toEqual({ value: frac(1, 4), reduced: false });
    expect(parseNumber('1/0')).toBeNull();
    expect(parseNumber('abc')).toBeNull();
  });

  it('prüft Antworten und gibt Hinweise', () => {
    expect(checkAnswer(frac(1, 4), 'dezimal', '0,25')).toBeNull();
    expect(checkAnswer(frac(1, 4), 'prozent', '25')).toBeNull();
    expect(checkAnswer(frac(1, 4), 'bruch', '2/8')).toBeNull();
    expect(checkAnswer(frac(1, 4), 'bruch', '2/8', true)).toMatch(/Kürze/);
    expect(checkAnswer(frac(1, 4), 'dezimal', '2,5')).toMatch(/Komma/);
    expect(checkAnswer(frac(1, 4), 'prozent', '0,25')).toMatch(/100/);
    expect(checkAnswer(frac(1, 4), 'bruch', '4/1')).toMatch(/vertauscht/);
    expect(checkAnswer(frac(1, 3), 'dezimal', '0,333')).toMatch(/Periode/);
    expect(checkAnswer(frac(1, 3), 'dezimal', '0,(3)')).toBeNull();
  });

  it('stellt lösbare Aufgaben', () => {
    for (const make of rngs)
      for (const level of levels) {
        const grid = gridTask(make(), level);
        expect(same(frac(grid.cells, 100), grid.value)).toBe(true);
        const figure = figureTask(make(), level);
        expect(same(frac(figure.filled.filter(Boolean).length, figure.parts), figure.value)).toBe(true);
        const convert = convertTask(make(), level);
        expect(convert.periodic).toBe(isPeriodic(convert.value));
        if (convert.periodic) expect(convert.given).toBe('bruch');
        const options = choices(make(), convert.value);
        expect(options).toHaveLength(4);
        expect(options.filter((o) => same(o, convert.value))).toHaveLength(1);
        for (const kind of COMPARE_KINDS) {
          const task = compareTask(make(), level, kind);
          expect(task.options[task.right]).toBeDefined();
          expect(new Set(task.options).size).toBe(task.options.length);
          if (task.kind === 'kreis') expect(task.slices.reduce((sum, s) => sum + s.percent, 0)).toBe(100);
        }
      }
  });

  it('mischt Paare und Quartette mit eindeutigen Werten', () => {
    for (const make of rngs)
      for (const level of levels) {
        const memory = memoryDeck(make(), level);
        for (const card of memory) {
          const partners = memory.filter((c) => same(c.value, card.value));
          expect(partners).toHaveLength(2);
          expect(partners[0]!.form).not.toBe(partners[1]!.form);
        }
        const quartets = quartetDeck(make(), level);
        for (const card of quartets) expect(isQuartet(quartets.filter((c) => same(c.value, card.value)))).toBe(true);
        expect(isQuartet(quartets.slice(0, 3))).toBe(false);
      }
  });
});
