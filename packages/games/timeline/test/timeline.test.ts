import { Rng } from '@brett-und-blatt/engine';
import { gameContractChecks, sampleLearnOptions } from '@brett-und-blatt/engine/testing';
import { describe, expect, it, test } from 'vitest';
import type { EventItem } from '@brett-und-blatt/engine';
import { buildQuestion, formatScaleValue, gameModule, isNumberSeries, NUMBER_PACK, parseScaleValue, scoreTimeline, splitItem, timelineSetsFromLearn } from '../src';

describe('timeline: allgemeine Prüfungen', () => {
  for (const check of gameContractChecks(gameModule, { randomGames: 8, extraOptionSets: [sampleLearnOptions('event', 14)] })) test(check.name, check.run, 120_000);
});

describe('timeline: Regeln', () => {
  it('trennt die Jahreszahl vom Namen, damit die Anzeige nichts verrät', () => {
    expect(splitItem('Telefon (1876)')).toEqual({ name: 'Telefon', year: '1876' });
    expect(splitItem('Pfingsten')).toEqual({ name: 'Pfingsten', year: '' });
    const q = buildQuestion({ id: 'x', title: 'T', items: ['A (1)', 'B (2)', 'C (3)'] }, Rng.fromSeed('s'));
    expect(q.items.join('')).not.toMatch(/\d/);
    expect(q.order!.map((i) => q.items[i])).toEqual(['A', 'B', 'C']);
    expect(q.order!.map((i) => q.years![i])).toEqual(['1', '2', '3']);
  });

  it('zeigt nie die fertige Reihenfolge', () => {
    for (let i = 0; i < 50; i++) {
      const q = buildQuestion({ id: 'x', title: 'T', items: ['A', 'B', 'C'] }, Rng.fromSeed(`s${i}`));
      expect(q.items).not.toEqual(['A', 'B', 'C']);
    }
  });

  it('wertet Plätze und die ganz richtige Reihenfolge', () => {
    expect(scoreTimeline([2, 0, 1], [[2, 0, 1], [2, 1, 0], [0, 1, 2], null])).toEqual([10, 2, 0, 0]);
  });

  it('verbirgt die Lösung und prüft die Antwort', () => {
    const s = gameModule.setup(2, {}, 's');
    const v = gameModule.playerView(s, 0).questions[0]!;
    expect(v.order).toBeNull();
    expect(v.years).toBeNull();
    const n = v.items.length;
    expect(gameModule.isLegal!(s, 0, { type: 'answer', answer: new Array(n).fill(0) })).toBe(false);
    expect(gameModule.isLegal!(s, 0, { type: 'answer', answer: v.items.map((_, i) => i) })).toBe(true);
  });

  it('der schwere Bot kennt die Reihenfolge', () => {
    const s = gameModule.setup(1, {}, 's');
    const q = s.questions[0]!;
    const move = gameModule.bots[0]!.chooseMove({ module: gameModule, view: gameModule.playerView(s, 0), seat: 0, level: 'hard', rng: Rng.fromSeed('b'), timeBudgetMs: 10, now: () => 0 });
    expect(move).toEqual({ type: 'answer', answer: q.order });
  });
});

describe('timeline: Zahlenstrahl (#1130)', () => {
  const ev = (event: string, rank: number, series = 'Zahlen'): EventItem => ({ kind: 'event', id: `${series}:${event}`, event, rank, series });

  it('liest und schreibt Zahlenwerte', () => {
    expect(parseScaleValue('0,75')).toBe(0.75);
    expect(parseScaleValue('≈ 0,333')).toBe(0.333);
    expect(parseScaleValue('−1,5')).toBe(-1.5);
    expect(parseScaleValue('1876')).toBe(1876);
    expect(parseScaleValue('um 1970')).toBeNull();
    expect(formatScaleValue(-1.5)).toBe('−1,5');
    expect(formatScaleValue(2 / 3)).toBe('0,667');
  });

  it('erkennt Reihen mit Zahlenwerten als Rang, nicht aber 1, 2, 3 …', () => {
    expect(isNumberSeries('Zahlen', [ev('3/4', 0.75), ev('0,7', 0.7), ev('2/3', 2 / 3)])).toBe(true);
    expect(isNumberSeries('Zahlen', [ev('−3', -3), ev('1', 1), ev('5', 5)])).toBe(true);
    expect(isNumberSeries('Bibel', [ev('A', 1), ev('B', 2), ev('C', 3)])).toBe(false);
    expect(isNumberSeries('Zahlenstrahl: Ganze Zahlen', [ev('1', 1), ev('2', 2), ev('3', 3)])).toBe(true);
    expect(isNumberSeries('Mix', [{ ...ev('A', 0.5), year: 1900 }])).toBe(false);
  });

  it('eigener Stoff mit Zahlenwerten wird ein Zahlenstrahl mit Werten in der Lösung', () => {
    const items = [ev('3/4', 0.75), ev('0,7', 0.7), ev('72 %', 0.72), ev('2/3', 2 / 3), ev('0,8', 0.8), ev('1/2', 0.5)];
    const [set] = timelineSetsFromLearn(items, 1, Rng.fromSeed('z'), 'Brüche');
    expect(set!.scale).toBe('number');
    const q = buildQuestion(set!, Rng.fromSeed('q'));
    expect(q.scale).toBe('number');
    const values = q.order!.map((i) => parseScaleValue(q.years![i]!)!);
    expect([...values].sort((a, b) => a - b)).toEqual(values);
    expect(q.items.join(' ')).not.toMatch(/\(/);
  });

  it('das Paket Zahlen läuft als Zahlenstrahl, „Alles gemischt“ enthält es nicht', () => {
    const numbers = gameModule.setup(1, { pack: NUMBER_PACK }, 's');
    expect(numbers.questions.every((q) => q?.scale === 'number')).toBe(true);
    for (const q of numbers.questions.map((x) => x!)) {
      const values = q.order!.map((i) => parseScaleValue(q.years![i]!));
      expect(values.every((v) => v !== null)).toBe(true);
      expect([...(values as number[])].sort((a, b) => a - b)).toEqual(values);
    }
    for (let i = 0; i < 10; i++) expect(gameModule.setup(1, { pack: 'all' }, `a${i}`).questions.some((q) => q?.scale)).toBe(false);
  });
});
