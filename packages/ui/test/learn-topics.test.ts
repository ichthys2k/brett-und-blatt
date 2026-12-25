import { addNote, BUB_LEARN_NOTETYPES, contentPackCollection, emptyCollection, readContentPack, Rng, STOCK_BASIC_ID, type AnkiCollection } from '@brett-und-blatt/engine';
import { describe, expect, it } from 'vitest';
import fragenText from '../../../content/mathe/fragen.txt';
import merkText from '../../../content/mathe/merkkaesten.txt';
import paareText from '../../../content/mathe/paare.txt';
import { classifyLearnItem, filterLevel, learnTopics, levelsOf, topicChoiceItems, topicGroup, topicLabel } from '../src/packs/learnTopics';
import type { LearnSource } from '../src/packs/LearnPicker';

const TEXTS: Record<string, string> = { 'mathe/fragen': fragenText, 'mathe/paare': paareText, 'mathe/merkkaesten': merkText };
const official = (path: string): LearnSource => {
  const text = TEXTS[path]!;
  return { key: `bub:${path}`, group: 'Offizielle Pakete', col: contentPackCollection(readContentPack(text, path)) };
};

/** Eine Sammlung wie aus „Mathe 6 – 01 Brüche.apkg“: Unterstapel je Lernart. */
function ankiPack(): AnkiCollection {
  let col = emptyCollection();
  const add = (deck: string, front: string, back: string, tags: string[]) => {
    let did = col.decks.find((d) => d.name === deck)?.id;
    if (did === undefined) {
      did = Math.max(...col.decks.map((d) => d.id)) + 1;
      col = { ...col, decks: [...col.decks, { ...col.decks[0]!, id: did, name: deck }] };
    }
    col = addNote(col, { notetypeId: STOCK_BASIC_ID, deckId: did, fields: [front, back], tags }).col;
  };
  add('Mathe 6::01 Brüche::2 Begriffe', 'Zähler', 'Zahl über dem Bruchstrich', ['kapitel::01', 'niveau::g', 'thema::bruchbegriff']);
  add('Mathe 6::01 Brüche::3 Aufgaben', 'Kürze \\(\\frac{18}{24}\\)', '\\(\\frac{3}{4}\\)', ['niveau::m', 'thema::kuerzen']);
  add('Mathe 6::02 Rechnen mit Brüchen::3 Aufgaben', '\\(\\frac{1}{4} + \\frac{2}{3}\\)', '\\(\\frac{11}{12}\\)', ['niveau::e']);
  return col;
}

describe('Lernstoff nach Fach, Klasse und Thema (#1186)', () => {
  it('liest Fach, Klasse und Thema aus Stapelnamen, Schlagwörtern und offiziellen Pfaden', () => {
    expect(classifyLearnItem({ deck: 'Mathe 6::01 Brüche::3 Aufgaben', tags: ['thema::kuerzen'] }, 'apkg:1')).toEqual({ subject: 'Mathe', grade: '6', topic: 'Brüche', nr: '01' });
    expect(classifyLearnItem({ deck: 'Brett & Blatt::Mathe::Brüche', tags: ['klasse::6', 'niveau::g'] }, 'bub:mathe/fragen')).toEqual({ subject: 'Mathe', grade: '6', topic: 'Brüche' });
    expect(classifyLearnItem({ deck: 'Brett & Blatt::Bibel-Quiz' }, 'bub:bibelquiz/fragen')).toEqual({ subject: 'Religion', grade: '', topic: 'Bibel-Quiz' });
    expect(classifyLearnItem({ deck: 'Brett & Blatt::Paare::Englisch' }, 'bub:paare/englisch')).toMatchObject({ subject: 'Englisch', topic: 'Englisch' });
    expect(classifyLearnItem({ deck: 'Religion Klasse 5::Advent', tags: [] }, 'own')).toEqual({ subject: 'Religion', grade: '5', topic: 'Advent' });
    expect(classifyLearnItem({ deck: 'Vokabeln::Unit 3', tags: ['fach::englisch', 'klasse::7'] }, 'own')).toEqual({ subject: 'Englisch', grade: '7', topic: 'Vokabeln › Unit 3' });
    expect(classifyLearnItem({ deck: 'Meine Karten', tags: [] }, 'own')).toEqual({ subject: 'Ohne Fach', grade: '', topic: 'Meine Karten' });
    expect(levelsOf({ tags: ['niveau::M', 'niveau::e'] })).toEqual(['m', 'e']);
  });

  it('fasst gleiche Themen aus mehreren Quellen zu einem zusammen', () => {
    const sources: LearnSource[] = [{ key: 'apkg:1', group: 'Anki-Paket: Mathe 6 – 01 Brüche', col: ankiPack() }, ...['fragen', 'paare', 'merkkaesten'].map((f) => official(`mathe/${f}`))];
    const topics = learnTopics(sources, {});
    const brueche = topics.find((t) => t.subject === 'Mathe' && t.grade === '6' && t.topic === 'Brüche')!;
    expect(brueche.parts.map((p) => p.source.key)).toEqual(['apkg:1', 'bub:mathe/fragen', 'bub:mathe/paare', 'bub:mathe/merkkaesten']);
    expect(brueche.nr).toBe('01');
    expect(topicLabel(brueche)).toBe('01 Brüche');
    expect(topicGroup(brueche)).toBe('Mathe · Klasse 6');
    expect(brueche.direct.choice).toBeGreaterThan(0);
    expect(brueche.direct.cloze).toBeGreaterThan(0);
    // Mathe 6 steht vor „Ohne Fach“, Kapitel 01 vor 02
    const mathe = topics.filter((t) => t.subject === 'Mathe' && t.grade === '6');
    expect(mathe.findIndex((t) => t.nr === '01')).toBeLessThan(mathe.findIndex((t) => t.nr === '02'));
    // Ein Spiel bekommt den ganzen Stoff, mit eindeutigen Kennungen
    const items = topicChoiceItems(brueche, 'choice', Rng.fromSeed('t', 'x'));
    expect(items.length).toBeGreaterThan(5);
    expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
  });

  it('filtert nach Niveau; Einträge ohne Niveau gelten für alle', () => {
    const col = ankiPack();
    const g = learnTopics([{ key: 'apkg:1', group: 'Anki', col }], {}, 'g');
    expect(g.map((t) => t.topic)).toEqual(['Brüche']);
    expect(filterLevel([{ kind: 'pair', id: 'a', a: 'x', b: 'y' }], 'e')).toHaveLength(1);
  });

  it('eigener Karteikasten zählt für den Lernstand', () => {
    let col = emptyCollection();
    col = { ...col, notetypes: [...col.notetypes, ...BUB_LEARN_NOTETYPES] };
    col = { ...col, decks: [...col.decks, { ...col.decks[0]!, id: 2, name: 'Mathe 6::01 Brüche' }] };
    for (let i = 0; i < 3; i++) col = addNote(col, { notetypeId: STOCK_BASIC_ID, deckId: 2, fields: [`a${i}`, `b${i}`], tags: [] }).col;
    const [topic] = learnTopics([{ key: 'own', group: 'Eigene Sammlung', col, own: true }], {});
    expect(topic!.own).toBe(true);
    expect(topicChoiceItems(topic!, 'pair', Rng.fromSeed('t', 'x')).every((i) => i.id.startsWith('n-'))).toBe(true);
  });
});

describe('Schlagwörter mit mehreren Klassen und Ebenen', () => {
  const info = (tags: string[], deck = 'Stoff') => classifyLearnItem({ deck, tags }, 'own');

  it('liest Bereiche, Aufzählungen und verschachtelte Fächer', () => {
    expect(info(['klasse::5-6']).grade).toBe('5');
    expect(info(['klasse::5/6']).grade).toBe('5');
    expect(info(['fach::Mathe::Brüche', 'klasse::6'])).toMatchObject({ subject: 'Mathe', grade: '6' });
  });

  it('hält eine Zahl ohne „Klasse“ nicht für eine Klassenstufe', () => {
    expect(info([], '12::Anatomie')).toMatchObject({ grade: '', topic: '12 › Anatomie' });
    expect(info([], 'Klasse 6::Brüche')).toMatchObject({ grade: '6', topic: 'Brüche' });
  });
});
