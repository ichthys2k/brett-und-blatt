import { encodeLearnOption, type PollItem } from '@brett-und-blatt/engine';
import { gameContractChecks, sampleLearnOptions } from '@brett-und-blatt/engine/testing';
import { describe, expect, it, test } from 'vitest';
import { frequencyCsv, frequencyTable, gameModule, scoreMajority } from '../src';

describe('majority: allgemeine Prüfungen', () => {
  for (const check of gameContractChecks(gameModule, { randomGames: 8, extraOptionSets: [sampleLearnOptions('poll', 6), { scoring: 'shared', classGoal: '40' }, { ownWords: 'Lieblingsfarbe? Rot; Blau\nLieblingstier: Hund; Katze; Maus' }] })) test(check.name, check.run, 120_000);
});

describe('majority: Regeln', () => {
  it('gibt Punkte nach dem Anteil gleicher Antworten', () => {
    expect(scoreMajority([0, 0, 0, 0])).toEqual([10, 10, 10, 10]);
    expect(scoreMajority([0, 0, 0, 1])).toEqual([8, 8, 8, 3]);
    expect(scoreMajority([0, 1, null])).toEqual([5, 5, 0]);
  });

  it('nimmt nur vorhandene Antworten an und verbirgt fremde', () => {
    let s = gameModule.setup(3, {}, 's');
    expect(gameModule.isLegal!(s, 0, { type: 'answer', answer: 99 })).toBe(false);
    s = gameModule.applyMove(s, 0, { type: 'answer', answer: 1 }).state;
    expect(gameModule.playerView(s, 1).answers[0]).toBeNull();
    expect(gameModule.isLegal!(s, 0, { type: 'answer', answer: 0 })).toBe(false);
  });

  it('alle Fragen haben zwei bis sechs verschiedene Antworten', () => {
    const s = gameModule.setup(3, { count: '15' }, 'x');
    for (const q of s.questions) {
      expect(q!.options.length).toBeGreaterThanOrEqual(2);
      expect(q!.options.length).toBeLessThanOrEqual(6);
      expect(new Set(q!.options).size).toBe(q!.options.length);
    }
  });

  it('spielt eigene Umfragen (poll) und verbirgt künftige Fragen in playerView', () => {
    const items: PollItem[] = Array.from({ length: 5 }, (_, i) => ({
      kind: 'poll',
      id: `umfrage:${i + 1}`,
      question: `Lieblingsfach ${i + 1}?`,
      answers: ['Mathe', 'Deutsch', 'Kunst'],
    }));
    const lern = encodeLearnOption({ name: 'Klassenrat', kind: 'poll', items });
    let s = gameModule.setup(3, { lern, count: '5' }, 'own-majority');

    expect(s.questions).toHaveLength(5);
    expect(items.map((i) => i.id)).toContain(s.questions[0]!.id);

    // Künftige Fragen sind in playerView verborgen
    const view0 = gameModule.playerView(s, 0);
    expect(view0.questions[0]).not.toBeNull();
    expect(view0.questions[1]).toBeNull();

    // Alle antworten -> Runde löst auf
    s = gameModule.applyMove(s, 0, { type: 'answer', answer: 0 }).state;
    s = gameModule.applyMove(s, 1, { type: 'answer', answer: 0 }).state;
    s = gameModule.applyMove(s, 2, { type: 'answer', answer: 1 }).state;
    expect(s.phase).toBe('reveal');
    expect(s.gained[0]).toBeGreaterThan(s.gained[2]!);
  });
});

describe('majority: Klassendaten (#1133)', () => {
  const q = { id: 'q', text: 'Lieblingsfach; ehrlich?', options: ['Mathe', 'Deutsch', 'Sport'] };

  it('zählt absolute und relative Häufigkeiten ohne Namen', () => {
    const { rows, total } = frequencyTable(q, [0, 2, 0, null, 0, 2]);
    expect(total).toBe(5);
    expect(rows.map((r) => r.count)).toEqual([3, 0, 2]);
    expect(rows.map((r) => r.share)).toEqual([0.6, 0, 0.4]);
    expect(frequencyTable(q, [null, null]).rows.every((r) => r.share === 0)).toBe(true);
  });

  it('schreibt die Tabelle als CSV mit Semikolon und Dezimalkomma', () => {
    const csv = frequencyCsv(q, [0, 1, 1]).split('\r\n');
    expect(csv[0]).toBe('"Lieblingsfach; ehrlich?"');
    expect(csv[1]).toBe('Antwort;absolute Häufigkeit;relative Häufigkeit;Prozent');
    expect(csv[2]).toBe('Mathe;1;1/3;33,3');
    expect(csv[3]).toBe('Deutsch;2;2/3;66,7');
    expect(csv[5]).toBe('Summe;3;3/3;100');
  });

  it('entschärft Formeln in Frage und Antworten (SRV-C-11)', () => {
    const csv = frequencyCsv({ id: 'f', text: '=1+1', options: ['@cmd', '-3'] }, [0]).split('\r\n');
    expect(csv[0]).toBe("'=1+1");
    expect(csv[2]).toBe("'@cmd;1;1/1;100");
    expect(csv[3]).toBe('-3;0;0/1;0');
  });

  it('nimmt eigene Umfragen statt der Pakete', () => {
    const s = gameModule.setup(3, sampleLearnOptions('poll', 6, { count: '10' }), 'u');
    expect(s.questions).toHaveLength(6);
    expect(s.questions.every((x) => x!.options.length >= 2)).toBe(true);
  });
});
