import { Rng } from '@brett-und-blatt/engine';
import { describe, expect, it } from 'vitest';
import type { Level } from '../src/lib/faltAufgaben';
import {
  betweenHint,
  betweenTask,
  compareHint,
  format,
  lineHint,
  lineTask,
  lupeAnswer,
  lupeHint,
  lupeStart,
  lupeTask,
  matches,
  middleOf,
  orderTask,
  parseDecimal,
  preimageHint,
  preimageTask,
  roundHint,
  roundTask,
  roundTo,
  signOf,
} from '../src/lib/zahlenstrahl';

const LEVELS: Level[] = ['leicht', 'schwer'];
const each = (check: (rng: Rng, level: Level) => void) => {
  for (const level of LEVELS) for (let i = 0; i < 300; i++) check(Rng.fromSeed(`${level}-${i}`), level);
};

describe('Dezimalzahlen lesen und schreiben', () => {
  it('schreibt mit Komma', () => {
    expect(format(2350)).toBe('2,35');
    expect(format(3000)).toBe('3');
    expect(format(3000, 1)).toBe('3,0');
    expect(format(5)).toBe('0,005');
    expect(format(2345, 1)).toBe('2,345');
  });
  it('liest Komma und Punkt, sonst nichts', () => {
    expect(parseDecimal(' 2,50 ')).toBe(2500);
    expect(parseDecimal('2.005')).toBe(2005);
    expect(parseDecimal('7')).toBe(7000);
    for (const bad of ['', ',5', '2,', '2,0001', 'zwei', '1,2,3', '-1']) expect(parseDecimal(bad), bad).toBeNull();
  });
});

describe('Aufgaben', () => {
  it('Zahlenstrahl: Strich liegt im Inneren, nur die richtige Zahl gilt', () => {
    each((rng, level) => {
      const task = lineTask(rng, level);
      expect(task.index).toBeGreaterThan(0);
      expect(task.index).toBeLessThan(10);
      expect(task.start % (task.step * 10)).toBe(0);
      expect(level === 'leicht' ? [100] : [10, 1]).toContain(task.step);
      expect(lineHint(task, task.target)).toBeNull();
      expect(lineHint(task, task.target + task.step)).toMatch(/zu groß/);
      expect(parseDecimal(format(task.target))).toBe(task.target);
    });
  });

  it('Lupe: jede Stufe führt zur Zahl', () => {
    each((rng, level) => {
      const task = lupeTask(rng, level);
      task.steps.forEach((step, stage) => {
        const index = lupeAnswer(task, stage);
        const from = lupeStart(task, stage) + index * step;
        expect(from).toBeLessThanOrEqual(task.target);
        expect(task.target).toBeLessThan(from + step);
        expect(lupeHint(task, stage, index)).toBeNull();
        expect(lupeHint(task, stage, (index + 1) % 10)).not.toBeNull();
      });
      const last = task.steps.length - 1;
      expect(lupeStart(task, last) + lupeAnswer(task, last) * task.steps[last]!).toBe(task.target);
      expect(lupeAnswer(task, last)).toBeGreaterThan(0);
    });
  });

  it('Vergleichen und ordnen', () => {
    expect(signOf(2500, 2450)).toBe('>');
    each((rng, level) => {
      const task = orderTask(rng, level);
      if (task.kind === 'vergleich') {
        const right = signOf(task.left.value, task.right.value);
        expect(compareHint(task, right)).toBeNull();
        expect(parseDecimal(task.left.text)).toBe(task.left.value);
        expect(parseDecimal(task.right.text)).toBe(task.right.value);
      } else {
        const values = task.values.map((v) => v.value);
        expect(new Set(values).size).toBe(values.length);
        expect(values.length).toBeGreaterThanOrEqual(3);
        expect(values).not.toEqual([...values].sort((a, b) => a - b));
      }
    });
  });

  it('Dazwischen und Mitte', () => {
    each((rng, level) => {
      const task = betweenTask(rng, level);
      const middle = middleOf(task);
      expect(Number.isInteger(middle)).toBe(true);
      expect(Number.isInteger((task.high - task.low) / 10)).toBe(true);
      expect(betweenHint(task, middle)).toBeNull();
      expect(betweenHint(task, task.low)).not.toBeNull();
      expect(betweenHint(task, task.high)).not.toBeNull();
    });
  });

  it('rundet mit Übertrag', () => {
    expect(roundTo(2960, 100)).toBe(3000);
    expect(roundTo(4550, 100)).toBe(4600);
    expect(roundTo(4549, 100)).toBe(4500);
    expect(roundTo(4500, 1000)).toBe(5000);
    each((rng, level) => {
      const task = roundTask(rng, level);
      expect(task.value).toBeGreaterThan(0);
      expect(task.value % task.unit).not.toBe(0);
      expect(level === 'leicht' ? [1000] : [100, 10]).toContain(task.unit);
      const right = roundTo(task.value, task.unit);
      expect(roundHint(task, right)).toBeNull();
      expect(roundHint(task, right + task.unit)).not.toBeNull();
    });
  });

  it('Welche Zahlen ergeben gerundet …?', () => {
    each((rng, level) => {
      const task = preimageTask(rng, level);
      expect(new Set(task.options).size).toBe(6);
      expect(task.options.every((o) => o >= 0)).toBe(true);
      const good = task.options.filter((o) => matches(task, o));
      expect(good.length).toBeGreaterThanOrEqual(2);
      expect(good.length).toBeLessThanOrEqual(3);
      expect(preimageHint(task, good)).toBeNull();
      expect(preimageHint(task, good.slice(1))).toMatch(/fehlt/);
      expect(preimageHint(task, task.options)).toMatch(/wieder weg/);
    });
  });
});
