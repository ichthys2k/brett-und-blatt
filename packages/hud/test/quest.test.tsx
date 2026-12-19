// @vitest-environment node
/** Questanzeige und Sammelbuch (Vorhaben #1964, G5 #1970): Texte, Fortschritt, Merkliste, Markup, Lage in der Zielzone. */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { QuestChip } from '../src/QuestChip';
import {
  COLLECTION_KEY,
  DEFAULT_LAYOUTS,
  addCollected,
  collectedOf,
  collectionCount,
  collectionEntryLabel,
  collectionSpeech,
  collectionTotals,
  parseCollectionBook,
  placeWidgets,
  questChipCount,
  questChipCurrentGoal,
  questChipFraction,
  questChipKey,
  questChipLine,
  questChipSpeech,
  type CollectionData,
  type QuestChipData,
} from '../src/light';

const EMOJI = /\p{Extended_Pictographic}/u;
const PRESSURE = /nur noch|verlierst|verpasst|letzte chance|beeil|läuft ab|countdown/i;

const quest: QuestChipData = {
  id: 'welt:kloetzchenland:schuerfen',
  title: 'Ein Häuflein Klötzchen',
  giver: 'Baumeister Biber',
  goals: [{ id: 'schuerfen', text: 'Baue 20 Blöcke im Klötzchenland ab', n: 7, target: 20 }],
  more: 2,
};

describe('QuestChip: Regeln', () => {
  it('rechnet Fortschritt, aktuelles Ziel und Zahl', () => {
    expect(questChipFraction(quest)).toBeCloseTo(0.35);
    expect(questChipCount(quest)).toBe('7/20');
    expect(questChipLine(quest)).toBe('Baue 20 Blöcke im Klötzchenland ab: 7 von 20');
    const two: QuestChipData = { ...quest, goals: [{ id: 'a', text: 'Erst', n: 1, target: 1 }, { id: 'b', text: 'Dann', n: 0, target: 3 }] };
    expect(questChipCurrentGoal(two)?.id).toBe('b');
    expect(questChipFraction(two)).toBeCloseTo(0.25);
  });

  it('deckelt Überschuss und ungültige Zahlen und nennt „Geschafft“ ohne Druck', () => {
    const over: QuestChipData = { ...quest, goals: [{ id: 'a', text: 'x', n: 99, target: 20 }] };
    expect(questChipFraction(over)).toBe(1);
    expect(questChipFraction({ goals: [], done: false })).toBe(0);
    const done: QuestChipData = { ...quest, done: true };
    expect(questChipLine(done)).toBe('Geschafft');
    expect(questChipFraction(done)).toBe(1);
    expect(questChipCount(done)).toBe('');
  });

  it('der Vorleser nennt Titel, Auftraggeber, Schritt und weitere Aufgaben, ohne Druckwörter', () => {
    const speech = questChipSpeech(quest);
    expect(speech).toBe('Aufgabe: Ein Häuflein Klötzchen von Baumeister Biber. Baue 20 Blöcke im Klötzchenland ab: 7 von 20. Noch 2 weitere Aufgaben hier.');
    expect(PRESSURE.test(speech)).toBe(false);
    expect(questChipSpeech({ ...quest, more: 1 })).toContain('Noch eine weitere Aufgabe hier');
  });

  it('der Schlüssel wechselt mit Quest und Schritt, nicht mit dem Zähler', () => {
    expect(questChipKey(null)).toBe('');
    expect(questChipKey(quest)).toBe(questChipKey({ ...quest, goals: [{ id: 'schuerfen', text: 'x', n: 12, target: 20 }] }));
    expect(questChipKey(quest)).not.toBe(questChipKey({ ...quest, done: true }));
    expect(questChipKey(quest)).not.toBe(questChipKey({ ...quest, id: 'andere' }));
  });
});

describe('QuestChip: Markup und Lage', () => {
  const html = renderToStaticMarkup(createElement(QuestChip, { quest }));

  it('trägt Titel, Zahl und Balken sichtbar, den ganzen Satz als Vorlesetext, keine Emoji', () => {
    expect(html).toContain('Ein Häuflein Klötzchen');
    expect(html).toContain('7/20');
    expect(html).toContain('width:35%');
    expect(html).toContain('aria-label="Aufgabe: Ein Häuflein Klötzchen von Baumeister Biber.');
    expect(EMOJI.test(html)).toBe(false);
  });

  it('die geschaffte Quest sagt es freundlich', () => {
    const done = renderToStaticMarkup(createElement(QuestChip, { quest: { ...quest, done: true } }));
    expect(done).toContain('hud-quest-done');
    expect(done).toContain('width:100%');
  });

  it('liegt in der Zielzone und passt in alle vier Formen', () => {
    for (const [form, w, h] of [['desktop', 1280, 800], ['tv', 1920, 1080], ['phone-portrait', 390, 844], ['phone-landscape', 844, 390]] as const) {
      const result = placeWidgets(DEFAULT_LAYOUTS[form]!, w, h, {}, 1, { widgets: ['menuButton', 'people', 'goal'] });
      expect(result.missing, form).toEqual([]);
      const goal = result.rects.find((r) => r.widget === 'goal')!;
      expect(goal.width, form).toBeGreaterThan(150);
      for (const other of result.rects.filter((r) => r.widget !== 'goal')) {
        const apart = goal.x + goal.width <= other.x || other.x + other.width <= goal.x || goal.y + goal.height <= other.y || other.y + other.height <= goal.y;
        expect(apart, `${form}: ${other.widget}`).toBe(true);
      }
    }
  });
});

const book: CollectionData = {
  title: 'Sammelbuch',
  sections: [
    { id: 'funde', title: 'Funde', entries: [{ id: 'holz', name: 'Holz', found: true, count: 12 }, { id: 'sand', name: 'Sand', found: false }, { id: 'erde', name: 'Erde', found: true, count: 1 }] },
    { id: 'tiere', title: 'Tiere', entries: [{ id: 'hase', name: 'Hase', found: false }] },
    { id: 'leer', title: 'Leer', entries: [] },
  ],
};

describe('Sammelbuch: Regeln', () => {
  it('zählt je Abschnitt und zusammen', () => {
    expect(collectionCount(book.sections[0]!)).toEqual({ found: 2, total: 3 });
    expect(collectionTotals(book)).toEqual({ found: 2, total: 4 });
  });

  it('nennt den Zustand im Wort, nie nur in Farbe', () => {
    expect(collectionEntryLabel(book.sections[0]!.entries[0]!)).toBe('Holz: gefunden, 12-mal');
    expect(collectionEntryLabel(book.sections[0]!.entries[1]!)).toBe('Sand: noch nicht gefunden');
    expect(collectionEntryLabel(book.sections[0]!.entries[2]!)).toBe('Erde: gefunden');
    expect(collectionSpeech(book)).toBe('Funde: 2 von 3. Tiere: 0 von 1.');
  });
});

describe('Sammelbuch: Merkliste', () => {
  it('liegt je Gerät unter brett-und-blatt:sammelbuch', () => {
    expect(COLLECTION_KEY).toBe('brett-und-blatt:sammelbuch');
  });

  it('trägt neue Kennungen ein, ohne Doppelte, und meldet „keine Änderung“ als null', () => {
    const one = addCollected({}, 'kloetzchenland', 'tiere', ['hase', 'schaf'])!;
    expect([...collectedOf(one, 'kloetzchenland', 'tiere')]).toEqual(['hase', 'schaf']);
    expect(addCollected(one, 'kloetzchenland', 'tiere', ['hase'])).toBeNull();
    const two = addCollected(one, 'kloetzchenland', 'tiere', ['hase', 'fuchs'])!;
    expect([...collectedOf(two, 'kloetzchenland', 'tiere')]).toEqual(['hase', 'schaf', 'fuchs']);
  });

  it('liest kaputte Ablagen tolerant und verwirft ungültige Kennungen', () => {
    expect(parseCollectionBook(null)).toEqual({});
    expect(parseCollectionBook('{kaputt')).toEqual({});
    expect(parseCollectionBook('[1,2]')).toEqual({});
    expect(parseCollectionBook(JSON.stringify({ w: { s: ['gut', 'schlecht!', 7, 'gut'] }, 'böse welt': { s: ['x'] } }))).toEqual({ w: { s: ['gut'] } });
    expect(addCollected({}, 'w', 's', ['schlecht!'])).toBeNull();
  });
});
