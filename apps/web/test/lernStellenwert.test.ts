import { Rng } from '@brett-und-blatt/engine';
import { describe, expect, it } from 'vitest';
import {
  bundle,
  bundleDone,
  bundleTask,
  compareSign,
  countsOf,
  formatValue,
  isEqual,
  layHint,
  layTask,
  parseValue,
  sizeHint,
  sizeTask,
  stripHint,
  unbundle,
  valueOfCounts,
  zeroTask,
  type Counts,
} from '../src/lib/stellenwert';

const LEVELS = ['leicht', 'schwer'] as const;
const seeds = Array.from({ length: 300 }, (_, i) => i + 1);

describe('Stellenwert', () => {
  it('liest und schreibt Dezimalzahlen mit Komma', () => {
    expect(parseValue('12,50')).toBe(12_500);
    expect(parseValue('0,0050')).toBe(5);
    expect(parseValue('0,0005')).toBeNull();
    expect(parseValue('1.5')).toBeNull();
    expect(formatValue(1304)).toBe('1,304');
    expect(formatValue(500, 2)).toBe('0,50');
    expect(formatValue(30_000)).toBe('30');
    expect(valueOfCounts([0, 0, 0, 13, 0, 4])).toBe(1304);
  });

  it('legt Zahlen in die Tafel', () => {
    for (const level of LEVELS)
      for (const seed of seeds) {
        const task = layTask(Rng.fromSeed(`s${seed}`), level);
        expect(task.target).toBeGreaterThan(0);
        expect(task.target % (level === 'leicht' ? 10 : 1)).toBe(0);
        expect(countsOf(task.target).slice(task.columns).every((n) => n === 0)).toBe(true);
        expect(layHint(countsOf(task.target), task.target)).toBeNull();
      }
    expect(layHint([0, 0, 0, 13, 0, 4], 1304)).toContain('höchstens 9');
    expect(layHint(countsOf(500), 50)).toContain('falschen Spalten');
    expect(layHint(countsOf(700), 500)).toContain('zu groß');
  });

  it('bündelt und entbündelt ohne den Wert zu ändern', () => {
    expect(bundle([0, 0, 0, 10, 0, 0], 3)).toEqual([0, 0, 1, 0, 0, 0]);
    expect(bundle([0, 0, 0, 9, 0, 0], 3)).toBeNull();
    expect(unbundle([0, 0, 1, 0, 0, 0], 2)).toEqual([0, 0, 0, 10, 0, 0]);
    expect(unbundle([0, 0, 0, 0, 0, 1], 5)).toBeNull();
    for (const level of LEVELS)
      for (const seed of seeds) {
        const task = bundleTask(Rng.fromSeed(`s${seed}`), level);
        expect(bundleDone(task, task.counts)).toBe(false);
        let counts: Counts = task.counts;
        if (task.kind === 'bundle') {
          for (let i = 5; i > 0; i--) counts = bundle(counts, i) ?? counts;
        } else {
          const from = counts[task.column - 1]! > 0 ? task.column - 1 : task.column - 2;
          for (let i = from; i < task.column; i++) counts = unbundle(counts, i)!;
        }
        expect(bundleDone(task, counts)).toBe(true);
        expect(valueOfCounts(counts)).toBe(valueOfCounts(task.counts));
      }
  });

  it('stellt Nullen-Fallen', () => {
    expect(isEqual('0,5', '0,50')).toBe(true);
    expect(isEqual('0,5', '0,05')).toBe(false);
    expect(compareSign('0,05', '0,5')).toBe('<');
    expect(stripHint('30,5', 30_500)).toBeNull();
    expect(stripHint('30,50', 30_500)).toContain('überflüssig');
    expect(stripHint('3,5', 30_500)).toContain('geändert');
    for (const level of LEVELS)
      for (const seed of seeds) {
        const task = zeroTask(Rng.fromSeed(`s${seed}`), level);
        if (task.kind === 'equal') {
          expect(new Set(task.options).size).toBe(task.options.length);
          expect(task.options.filter((o) => isEqual(o, task.base))).toHaveLength(task.options.length / 2);
        } else if (task.kind === 'strip') {
          expect(task.shown).not.toBe(formatValue(task.value));
          expect(parseValue(task.shown)).toBe(task.value);
          expect(stripHint(formatValue(task.value), task.value)).toBeNull();
        } else expect(parseValue(task.left)).not.toBeNull();
      }
  });

  it('rechnet Größen ganzzahlig um', () => {
    let time = 0;
    let wrong = 0;
    for (const level of LEVELS)
      for (const seed of seeds) {
        const task = sizeTask(Rng.fromSeed(`s${seed}`), level);
        expect(Number.isInteger(task.value) && Number.isInteger(task.result)).toBe(true);
        expect(task.down ? task.value * task.factor : task.value).toBe(task.down ? task.result : task.result * task.factor);
        expect(sizeHint(task, `${formatValue(task.result)} ${task.to}`)).toBeNull();
        if (task.claim !== null && task.claim !== task.result) {
          expect(Number.isInteger(task.claim)).toBe(true);
          expect(sizeHint(task, formatValue(task.claim))).not.toBeNull();
          wrong++;
        }
        if (task.factor === 60) {
          expect(level).toBe('schwer');
          time++;
        }
      }
    expect(time).toBeGreaterThan(0);
    expect(wrong).toBeGreaterThan(0);
  });

  it('erklärt die Zeitfalle', () => {
    const task = { from: 'h', to: 'min', factor: 60, down: true, value: 1500, result: 90_000, claim: null };
    expect(sizeHint(task, '150')).toContain('60 Minuten');
  });
});
