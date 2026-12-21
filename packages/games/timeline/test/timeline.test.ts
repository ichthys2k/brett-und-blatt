import { Rng } from '@brett-und-blatt/engine';
import { gameContractChecks, sampleLearnOptions } from '@brett-und-blatt/engine/testing';
import { describe, expect, it, test } from 'vitest';
import type { EventItem } from '@brett-und-blatt/engine';
import { BAND_MODE, buildQuestion, centuryHint, correctGaps, dealBand, formatScaleValue, gameModule, isNumberSeries, NUMBER_PACK, parseScaleValue, parseYear, scoreBandGap, scoreTimeline, splitItem, timelineSetsFromLearn } from '../src';
import type { TimelineState } from '../src';

describe('timeline: allgemeine Prüfungen', () => {
  for (const check of gameContractChecks(gameModule, {
    randomGames: 8,
    extraOptionSets: [sampleLearnOptions('event', 14), { modus: BAND_MODE }, { modus: BAND_MODE, bandPack: 'geschichte', count: '15', seconds: 'none' }, { ...sampleLearnOptions('event', 14), modus: BAND_MODE }],
  }))
    test(check.name, check.run, 120_000);
});

describe('timeline: Regeln', () => {
  it('Jahre vor Christus stehen vor denen nach Christus und heißen „v. Chr.“ (#2007)', () => {
    const event = (id: string, name: string, year: number): EventItem => ({ id, kind: 'event', event: name, year, series: 'Rom' });
    const rom = [event('1', 'Ende Westroms', 476), event('2', 'Gründung Roms', -753), event('3', 'Tod Caesars', -44), event('4', 'Hannibal zieht über die Alpen', -218), event('5', 'Ausbruch des Vesuvs', 79)];
    const q = buildQuestion(timelineSetsFromLearn(rom, 1, Rng.fromSeed('rom'), 'Rom')[0]!, Rng.fromSeed('q'));
    expect(q.order!.map((i) => q.items[i])).toEqual(['Gründung Roms', 'Hannibal zieht über die Alpen', 'Tod Caesars', 'Ausbruch des Vesuvs', 'Ende Westroms']);
    expect(q.order!.map((i) => q.years![i])).toEqual(['753 v. Chr.', '218 v. Chr.', '44 v. Chr.', '79', '476']);
    expect(parseYear('753 v. Chr.')).toBe(-753);
  });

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

describe('timeline: Zeitband (#1360)', () => {
  const band = [{ value: 1500 }, { value: 1800 }, { value: 1805 }, { value: 1950 }];

  it('liest Jahreszahlen aus dem Katalog', () => {
    expect(parseYear('1876')).toBe(1876);
    expect(parseYear('um 1450')).toBe(1450);
    expect(parseYear('753 v. Chr.')).toBe(-753);
    expect(parseYear('um 2500 v. Chr.')).toBe(-2500);
    expect(parseYear('1519–1522')).toBe(1519);
    expect(parseYear('1920er')).toBe(1920);
    expect(parseYear('')).toBeNull();
  });

  it('nennt die Jahrhunderthälfte als letzten Hinweis', () => {
    expect(centuryHint(1876)).toBe('Zweite Hälfte des 19. Jahrhunderts');
    expect(centuryHint(1900)).toBe('Zweite Hälfte des 19. Jahrhunderts');
    expect(centuryHint(1901)).toBe('Erste Hälfte des 20. Jahrhunderts');
    expect(centuryHint(-753)).toBe('Erste Hälfte des 8. Jahrhunderts v. Chr.');
    expect(centuryHint(-720)).toBe('Zweite Hälfte des 8. Jahrhunderts v. Chr.');
  });

  it('findet die richtige Lücke, bei gleichem Jahr beide Nachbarlücken', () => {
    expect(correctGaps(band, 1400)).toEqual([0]);
    expect(correctGaps(band, 1600)).toEqual([1]);
    expect(correctGaps(band, 1802)).toEqual([2]);
    expect(correctGaps(band, 2000)).toEqual([4]);
    expect(correctGaps(band, 1800)).toEqual([1, 2]);
  });

  it('wertet nach Engstelle und Hinweisstufe', () => {
    // eng (5 Jahre)
    expect([0, 1, 2].map((s) => scoreBandGap(band, 1802, 2, s))).toEqual([4, 3, 2]);
    // mittel (1805 bis 1950 ist weit, 1500 bis 1800 auch) – eigenes Band für mittel
    const mid = [{ value: 1900 }, { value: 1930 }];
    expect([0, 1, 2].map((s) => scoreBandGap(mid, 1910, 1, s))).toEqual([3, 2, 1]);
    // weit und am Rand
    expect([0, 1, 2].map((s) => scoreBandGap(band, 1600, 1, s))).toEqual([2, 1, 1]);
    expect(scoreBandGap(band, 1400, 0, 0)).toBe(2);
    // Nachbarlücke und daneben
    expect([0, 1, 2].map((s) => scoreBandGap(band, 1802, 1, s))).toEqual([1, 1, 0]);
    expect(scoreBandGap(band, 1802, 4, 0)).toBe(0);
  });

  it('teilt Anker gut verteilt und höchstens eine Karte je Jahr aus', () => {
    const pool = Array.from({ length: 30 }, (_, i) => ({ name: `K${i}`, year: String(1000 + (i % 20) * 50), value: 1000 + (i % 20) * 50, topic: 'T' }));
    const { anchors, cards } = dealBand(pool, 10, Rng.fromSeed('d'));
    expect(anchors).toHaveLength(3);
    expect(cards).toHaveLength(10);
    const values = [...anchors, ...cards].map((c) => c.value);
    expect(new Set(values).size).toBe(values.length);
  });

  it('läuft mit drei Hinweisstufen als Systemzug und verbirgt spätere Stufen und das Jahr', () => {
    let s: TimelineState = gameModule.setup(2, { modus: BAND_MODE, seconds: '30' }, 'z');
    expect(s.stages).toBe(3);
    expect(gameModule.systemDelayMs!(s)).toBe(10_000);
    const view = () => gameModule.playerView(s, 0).questions[0]!;
    expect(view().value).toBeNull();
    expect(view().years).toBeNull();
    expect(view().hints).toEqual([null, null]);
    expect(view().band).toHaveLength(3);
    expect(gameModule.legalMoves(s, 0)).toHaveLength(4);
    s = gameModule.applyMove(s, 0, { type: 'answer', answer: [1] }).state;
    expect(gameModule.legalMoves(s, 'system')).toEqual([{ type: 'hint' }]);
    s = gameModule.applyMove(s, 'system', { type: 'hint' }).state;
    expect(view().hints![0]).toMatch(/^Thema: /);
    expect(view().hints![1]).toBeNull();
    s = gameModule.applyMove(s, 'system', { type: 'hint' }).state;
    expect(view().hints![1]).toMatch(/Hälfte/);
    expect(gameModule.legalMoves(s, 'system')).toEqual([{ type: 'close' }]);
    s = gameModule.applyMove(s, 1, { type: 'answer', answer: [1] }).state;
    expect(s.phase).toBe('reveal');
    expect(s.answerStages).toEqual([0, 2]);
    const q = s.questions[0]!;
    expect(s.gained).toEqual([scoreBandGap(q.band!, q.value!, 1, 0), scoreBandGap(q.band!, q.value!, 1, 2)]);
    // Nächste Runde: die Karte liegt jetzt im Band, die Stufen beginnen von vorn.
    s = gameModule.applyMove(s, 'system', { type: 'next' }).state;
    expect(s.stage).toBe(0);
    expect(s.questions[1]!.band).toHaveLength(4);
    expect(s.questions[1]!.band!.some((c) => c.name === q.items[0])).toBe(true);
  });

  it('ohne Zeitlimit gehen die Stufen trotzdem auf, danach wartet das Spiel', () => {
    let s: TimelineState = gameModule.setup(1, { modus: BAND_MODE, seconds: 'none' }, 'n');
    expect(gameModule.currentPlayers(s)).toContain('system');
    s = gameModule.applyMove(s, 'system', { type: 'hint' }).state;
    s = gameModule.applyMove(s, 'system', { type: 'hint' }).state;
    expect(gameModule.currentPlayers(s)).toEqual([0]);
    expect(gameModule.legalMoves(s, 'system')).toEqual([]);
  });

  it('der schwere Bot liegt meist richtig', () => {
    let hits = 0;
    for (let i = 0; i < 40; i++) {
      const s = gameModule.setup(1, { modus: BAND_MODE }, `b${i}`);
      const q = s.questions[0]!;
      const move = gameModule.bots[0]!.chooseMove({ module: gameModule, view: gameModule.playerView(s, 0), seat: 0, level: 'hard', rng: Rng.fromSeed(`r${i}`), timeBudgetMs: 10, now: () => 0 });
      if (move.type === 'answer' && scoreBandGap(q.band!, q.value!, move.answer[0]!, 0) >= 2) hits++;
    }
    expect(hits).toBeGreaterThan(28);
  });

  it('die Spielart Reihenfolge bleibt unverändert', () => {
    const s = gameModule.setup(1, {}, 's');
    expect(s.stages).toBeUndefined();
    expect(s.questions[0]!.band).toBeUndefined();
  });
});
