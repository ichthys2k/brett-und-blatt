import { afterEach, describe, expect, it } from 'vitest';
import { dayNumber, dayStart, emptyCollection, emptyLearnBook, learnTopics, mergeCollections, mergeLearnBooks, type AnkiCollection, type LearnBook, type LearnSource } from '../src';

const TZ = process.env.TZ;
afterEach(() => {
  if (TZ === undefined) delete process.env.TZ;
  else process.env.TZ = TZ;
});

describe('Lerntag über die Zeitumstellung', () => {
  it('wechselt im Winter zur selben Uhrzeit wie bei einem im Sommer angelegten Lernbuch', () => {
    process.env.TZ = 'Europe/Berlin';
    const crt = new Date(2026, 6, 1).getTime() / 1000;
    const before = new Date(2026, 11, 14, 23, 30).getTime();
    const after = new Date(2026, 11, 15, 0, 30).getTime();
    expect(dayNumber(crt, after)).toBe(dayNumber(crt, before) + 1);
    expect(dayNumber(crt, new Date(2026, 11, 14, 1).getTime())).toBe(dayNumber(crt, before));
    expect(dayStart(crt, after)).toBe(new Date(2026, 11, 15).getTime());
  });
});

describe('Zusammenführen bei gleichem Zeitstempel', () => {
  it('ergibt beim Lernbuch in beiden Richtungen dieselbe Karte', () => {
    const book = (due: number): LearnBook => ({ ...emptyLearnBook(1000), cards: { '1': [2, 2, due, 3, 2500, 4, 0, 0, 500, 0, 0, 0] } as LearnBook['cards'] });
    expect(mergeLearnBooks(book(5), book(9)).cards).toEqual(mergeLearnBooks(book(9), book(5)).cards);
  });

  it('ergibt bei der Sammlung in beiden Richtungen denselben Stapel', () => {
    const col = (name: string): AnkiCollection => ({ ...emptyCollection(), decks: [{ id: 7, name, mod: 100 }] as AnkiCollection['decks'] });
    expect(mergeCollections(col('A'), col('B')).decks).toEqual(mergeCollections(col('B'), col('A')).decks);
  });
});

describe('Themen mit zwei Klassenstufen', () => {
  it('führt eine Notiz unter jeder ihrer Klassen', () => {
    const col = {
      ...emptyCollection(),
      notetypes: [{ id: 1, name: 'Einfach', kind: 0, flds: [{ name: 'Vorderseite' }, { name: 'Rückseite' }], tmpls: [{ name: 'Karte 1', qfmt: '{{Vorderseite}}', afmt: '{{Rückseite}}' }], css: '', mod: 1 }],
      decks: [{ id: 2, name: 'Physik::Optik', mod: 1 }],
      notes: [{ id: 3, guid: 'g1', mid: 1, did: 2, mod: 1, tags: ['fach::physik', 'klasse::12', 'klasse::13'], fields: ['Frage', 'Antwort'] }],
    } as unknown as AnkiCollection;
    const source: LearnSource = { key: 'own', group: 'x', col };
    expect(learnTopics([source], {}, null, { counts: false }).map((t) => t.grade)).toEqual(['12', '13']);
  });
});
