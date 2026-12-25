import { describe, expect, it } from 'vitest';
import {
  addNote,
  BUB_ESTIMATE_NOTETYPE,
  BUB_EVENT_NOTETYPE,
  BUB_FACT_BOX_NOTETYPE,
  BUB_LEARN_NOTETYPES,
  BUB_POLL_NOTETYPE,
  BUB_QUARTETT_CARD_NOTETYPE,
  BUB_QUIZ_NOTETYPE,
  BUB_TASK_NOTETYPE,
  BUB_TERM_NOTETYPE,
  clozeQuestion,
  decodeLearnOption,
  deriveItems,
  distractorsFor,
  emptyCollection,
  encodeLearnOption,
  eventSeries,
  fieldHtml,
  fieldList,
  fieldText,
  learnItemsOf,
  learnOptionSpec,
  learnWords,
  LEARN_OPTION_MAX,
  parseNumber,
  quartettSetToAnki,
  renderCardSide,
  resolveOptions,
  Rng,
  STOCK_BASIC_ID,
  STOCK_CLOZE_ID,
  suggestMapping,
  type AnkiCollection,
  type AnkiNotetype,
  type ChoiceItem,
  type GameModule,
  type LearnItem,
} from '../src';

const rng = (seed = 's') => Rng.fromSeed(seed, 'lern');

function collection(): { col: AnkiCollection; deck: number } {
  let col = emptyCollection();
  col = { ...col, notetypes: [...col.notetypes, ...BUB_LEARN_NOTETYPES, BUB_QUARTETT_CARD_NOTETYPE] };
  const deck = col.decks[0]!.id;
  const add = (notetypeId: number, fields: string[], tags: string[] = []) => {
    const added = addNote(col, { notetypeId, deckId: deck, fields, tags }, 1_700_000_000_000 + col.notes.length);
    col = added.col;
  };
  add(STOCK_BASIC_ID, ['Hund', 'dog']);
  add(STOCK_BASIC_ID, ['Katze', 'cat']);
  add(STOCK_BASIC_ID, ['Maus', 'mouse']);
  add(STOCK_BASIC_ID, ['Pferd', 'horse']);
  add(BUB_QUIZ_NOTETYPE.id, ['Welcher Fluss fließt durch Köln?', 'Rhein', 'Elbe', 'Donau', 'Main', 'Köln liegt am Rhein.', 'https://de.wikipedia.org/wiki/Rhein', '', '2', '1', 'orte']);
  add(BUB_QUIZ_NOTETYPE.id, ['Wie heißt die Hauptstadt von Frankreich?', 'Paris', '', '', '', '', '', '🗼', '', '', ''], ['stufe::4', 'kategorie::orte']);
  add(BUB_ESTIMATE_NOTETYPE.id, ['Wie hoch ist die Zugspitze?', '2.962', 'm', '1000', '5000', '', '']);
  add(BUB_EVENT_NOTETYPE.id, ['Mauerfall', '1989', '', '', '', '']);
  add(BUB_EVENT_NOTETYPE.id, ['Mondlandung', '1969', '', '', '', '']);
  add(BUB_TERM_NOTETYPE.id, ['Photosynthese', 'Pflanzen machen aus Licht Zucker.', 'Licht<br>Pflanze<br>Zucker', 'grün; Blatt', '🌿', 'Fotosynthese']);
  add(BUB_POLL_NOTETYPE.id, ['Lieblingsfach?', 'Mathe<br>Deutsch<br>Sport']);
  add(STOCK_CLOZE_ID, ['Die Hauptstadt von {{c1::Frankreich}} ist {{c2::Paris::Stadt}}.', 'Erdkunde']);
  return { col, deck };
}

describe('Lernstoff-Notiztypen (#791)', () => {
  it('haben feste Kennungen, die Felder des Konzepts und Vorlagen mit Frage vorn und Lösung hinten', () => {
    expect(new Set(BUB_LEARN_NOTETYPES.map((nt) => nt.id)).size).toBe(BUB_LEARN_NOTETYPES.length);
    expect(BUB_LEARN_NOTETYPES.map((nt) => nt.name)).toEqual([
      'Brett & Blatt: Quizfrage',
      'Brett & Blatt: Schätzfrage',
      'Brett & Blatt: Ereignis',
      'Brett & Blatt: Begriff',
      'Brett & Blatt: Umfrage',
      'Brett & Blatt: Merkkasten',
      'Brett & Blatt: Aufgabenvorlage',
      'Brett & Blatt: Formel',
      'Brett & Blatt: Bildzonen',
      'Brett & Blatt: Satz',
      'Brett & Blatt: Wortformen',
    ]);
    expect(BUB_QUIZ_NOTETYPE.flds.map((f) => f.name)).toEqual(['Frage', 'Richtig', 'Falsch 1', 'Falsch 2', 'Falsch 3', 'Erklärung', 'Quelle', 'Bild', 'Stufe', 'Schwierigkeit', 'Kategorie']);
    for (const nt of BUB_LEARN_NOTETYPES) {
      expect(nt.tmpls).toHaveLength(1);
      // Lückentext-Typen (Merkkasten) zeigen hinten den aufgedeckten Text statt der Vorderseite mit Trennlinie.
      if (nt.type === 0) expect(nt.tmpls[0]!.afmt).toContain('<hr id=answer>');
      else expect(nt.tmpls[0]!.afmt).toContain('{{cloze:');
      expect(nt.css).toContain('.card');
    }
  });

  it('die Quizfrage verrät vorn weder Lösung noch Falschantworten', () => {
    const { col } = collection();
    const note = col.notes.find((n) => n.mid === BUB_QUIZ_NOTETYPE.id)!;
    const front = renderCardSide(col, note, 0, 'question');
    const back = renderCardSide(col, note, 0, 'answer');
    expect(front.html).toContain('Welcher Fluss');
    expect(front.html).not.toContain('Rhein');
    expect(front.html).not.toContain('Elbe');
    expect(back.html).toContain('Rhein');
    expect(back.html).toContain('Elbe');
  });
});

describe('Felder lesen', () => {
  it('Text, Listen und Zahlen', () => {
    expect(fieldText('a &amp; b<br>c&lt;d')).toBe('a & b\nc<d');
    expect(fieldText(fieldHtml('Ein „Zitat“ & <Tag>\n\nBedeutung'))).toBe('Ein „Zitat“ & <Tag>\n\nBedeutung');
    expect(fieldList('a<br>b<br>c')).toEqual(['a', 'b', 'c']);
    expect(fieldList('a; b ;c')).toEqual(['a', 'b', 'c']);
    expect(fieldList('a, b', true)).toEqual(['a', 'b']);
    expect(parseNumber('8,8')).toBe(8.8);
    expect(parseNumber('2.962')).toBe(2962);
    expect(parseNumber('1 000')).toBe(1000);
    expect(parseNumber('-753')).toBe(-753);
    expect(parseNumber('3.5')).toBe(3.5);
    expect(parseNumber('etwa 3')).toBeNull();
  });
});

describe('learnItemsOf', () => {
  it('liest eigene und eingebaute Notiztypen als Lernarten', () => {
    const { col, deck } = collection();
    const items = learnItemsOf(col, [deck]);
    expect(items.map((i) => i.kind)).toEqual(['pair', 'pair', 'pair', 'pair', 'choice', 'choice', 'estimate', 'event', 'event', 'term', 'poll', 'cloze']);
    const quiz = items[4] as ChoiceItem;
    expect(quiz).toMatchObject({ question: 'Welcher Fluss fließt durch Köln?', correct: 'Rhein', wrong: ['Elbe', 'Donau', 'Main'], level: 2, difficulty: 1, category: 'orte', info: 'Köln liegt am Rhein.' });
    expect(quiz.id).toBe(col.notes[4]!.guid);
    expect(quiz.noteId).toBe(col.notes[4]!.id);
    expect(items[5]).toMatchObject({ kind: 'choice', correct: 'Paris', wrong: [], image: '🗼', level: 4, category: 'orte' });
    expect(items[6]).toMatchObject({ kind: 'estimate', value: 2962, unit: 'm', min: 1000, max: 5000 });
    expect(items[7]).toMatchObject({ kind: 'event', event: 'Mauerfall', year: 1989 });
    expect(items[9]).toMatchObject({ kind: 'term', term: 'Photosynthese', taboo: ['Licht', 'Pflanze', 'Zucker'], hints: ['grün', 'Blatt'], image: '🌿', aliases: ['Fotosynthese'] });
    expect(items[10]).toMatchObject({ kind: 'poll', answers: ['Mathe', 'Deutsch', 'Sport'] });
    expect(items[11]).toMatchObject({ kind: 'cloze', gaps: [{ n: 1, answer: 'Frankreich' }, { n: 2, answer: 'Paris', hint: 'Stadt' }], info: 'Erdkunde' });
  });

  it('ordnet fremde Notiztypen nach den Namen ihrer Felder zu', () => {
    const foreign = (name: string, fields: string[]): AnkiNotetype => ({ ...BUB_POLL_NOTETYPE, id: 42, name, flds: fields.map((n, ord) => ({ name: n, ord })) });
    expect(suggestMapping(foreign('Quiz', ['Question', 'Answer', 'Wrong 1', 'Wrong 2']))).toEqual({ kind: 'choice', fields: { question: 0, correct: 1, wrong1: 2, wrong2: 3 } });
    expect(suggestMapping(foreign('Vokabeln', ['Deutsch', 'Englisch']))).toEqual({ kind: 'pair', fields: { a: 0, b: 1 } });
    expect(suggestMapping(foreign('Karte', ['Extra', 'Back', 'Front']))).toEqual({ kind: 'pair', fields: { a: 2, b: 1 } });
    expect(suggestMapping(foreign('Geschichte', ['Event', 'Year']))?.kind).toBe('event');
    expect(suggestMapping(foreign('Tabu', ['Begriff', 'Tabu']))?.kind).toBe('term');
    expect(suggestMapping(foreign('Leer', ['Nur eins']))).toBeNull();
  });

  it('nimmt eine eigene Zuordnung und beschränkt sich auf Stapel samt Unterstapeln', () => {
    let { col } = collection();
    const sub = { id: 77, name: `${col.decks[0]!.name}::Unter`, mod: 0 };
    const other = { id: 78, name: 'Anderes', mod: 0 };
    col = { ...col, decks: [...col.decks, sub, other] };
    col = addNote(col, { notetypeId: STOCK_BASIC_ID, deckId: sub.id, fields: ['oben', 'unten'] }, 1_800_000_000_000).col;
    col = addNote(col, { notetypeId: STOCK_BASIC_ID, deckId: other.id, fields: ['x', 'y'] }, 1_800_000_000_001).col;
    expect(learnItemsOf(col, [col.decks[0]!.id]).some((i) => i.kind === 'pair' && i.a === 'oben')).toBe(true);
    expect(learnItemsOf(col, [col.decks[0]!.id]).some((i) => i.kind === 'pair' && i.a === 'x')).toBe(false);
    const swapped = learnItemsOf(col, [other.id], { [STOCK_BASIC_ID]: { kind: 'pair', fields: { a: 1, b: 0 } } });
    expect(swapped).toEqual([expect.objectContaining({ kind: 'pair', a: 'y', b: 'x' })]);
  });

  it('liest Quartettkarten als Steckbriefe', () => {
    const set = {
      id: 'tiere',
      name: 'Tiere',
      properties: [{ id: 'weight', label: 'Gewicht', unit: 'kg', higherWins: true }],
      groups: [{ id: 'A', name: 'Savanne' }],
      cards: [
        { id: 'A1', name: 'Elefant', emoji: '🐘', values: { weight: 6000 } },
        { id: 'A2', name: 'Löwe', emoji: '🦁', values: { weight: 190 } },
      ],
    };
    const items = learnItemsOf(quartettSetToAnki(set));
    expect(items).toEqual([
      expect.objectContaining({ kind: 'profile', name: 'Elefant', group: 'Savanne', image: '🐘', values: [{ label: 'Gewicht', value: 6000, unit: 'kg', higherWins: true }] }),
      expect.objectContaining({ kind: 'profile', name: 'Löwe' }),
    ]);
  });
});

describe('Sprechbare Teile der Aufgaben (#1505)', () => {
  const taskItems = (): LearnItem[] => {
    let col = emptyCollection();
    col = { ...col, notetypes: [...col.notetypes, ...BUB_LEARN_NOTETYPES] };
    const deck = col.decks[0]!.id;
    const added = addNote(
      col,
      {
        notetypeId: BUB_TASK_NOTETYPE.id,
        deckId: deck,
        fields: ['Wie viele Äpfel bleiben, wenn {a} von {b} gegessen werden?', 'a: 1..3\nb: 4..9', 'b - a', '', '', '', '', '', '', '', '', '', '', '', ''],
        tags: [],
      },
      1_700_000_000_000,
    );
    return learnItemsOf(added.col, [deck]);
  };

  it('Aufgaben aus Vorlagen tragen die Teile, die zusammen den Aufgabentext ergeben', () => {
    const choices = deriveItems(taskItems(), 'choice', rng('teile'));
    expect(choices.length).toBeGreaterThan(0);
    for (const choice of choices) {
      expect(choice.speech?.length).toBeGreaterThan(1);
      expect(choice.speech!.join('')).toBe(choice.question);
    }
  });

  it('die Teile reisen im Wert der Option `lern` und kommen unverändert zurück', () => {
    const choices = deriveItems(taskItems(), 'choice', rng('teile'));
    const decoded = decodeLearnOption(encodeLearnOption({ name: 'Vorlagen', kind: 'choice', items: choices }), 1)!;
    expect(decoded.kind).toBe('choice');
    const returned = (decoded.items as ChoiceItem[]).filter((i) => i.speech);
    expect(returned.length).toBe(choices.filter((i) => i.speech).length);
    expect(returned[0]!.speech).toEqual(choices.find((i) => i.speech)!.speech);
  });
});

describe('Ableitungen', () => {
  const items = (): LearnItem[] => {
    const { col, deck } = collection();
    return learnItemsOf(col, [deck]);
  };

  it('Paar → Auswahlfrage mit Falschantworten aus dem Stapel, nur über den Seed-Rng', () => {
    const pairs = items().filter((i) => i.kind === 'pair');
    const a = deriveItems(pairs, 'choice', rng('x'));
    const b = deriveItems(pairs, 'choice', rng('x'));
    expect(a).toEqual(b);
    expect(a).toHaveLength(4);
    for (const q of a) {
      expect(q.wrong).toHaveLength(3);
      expect(q.wrong).not.toContain(q.correct);
      expect(new Set(q.wrong).size).toBe(3);
    }
    expect(a[0]).toMatchObject({ question: 'Hund', correct: 'dog' });
  });

  it('eigene Falschantworten gehen vor, fehlende werden ergänzt', () => {
    const choices = deriveItems(items(), 'choice', rng());
    const koeln = choices.find((c) => c.correct === 'Rhein')!;
    expect(koeln.wrong).toEqual(['Elbe', 'Donau', 'Main']);
    const paris = choices.find((c) => c.question === 'Wie heißt die Hauptstadt von Frankreich?')!;
    expect(paris.wrong).toHaveLength(3);
    expect(paris.wrong).not.toContain('Paris');
  });

  it('Zahlen bekommen Zahlen als Falschantworten', () => {
    const choices = deriveItems(items(), 'choice', rng());
    const year = choices.find((c) => c.question === 'Wann war das: Mauerfall?')!;
    expect(year.correct).toBe('1989');
    expect(year.wrong).toHaveLength(3);
    for (const w of year.wrong) expect(w).toMatch(/^\d+$/);
    const zugspitze = choices.find((c) => c.question === 'Wie hoch ist die Zugspitze?')!;
    for (const w of zugspitze.wrong) expect(w).toMatch(/^\d+ m$/);
  });

  it('Auswahlfrage → Paar, Lückentext → Auswahlfrage und Wort, Ereignis → Schätzfrage und Reihe', () => {
    const all = items();
    const pairs = deriveItems(all, 'pair', rng());
    expect(pairs).toContainEqual(expect.objectContaining({ a: 'Welcher Fluss fließt durch Köln?', b: 'Rhein' }));
    expect(pairs).toContainEqual(expect.objectContaining({ a: 'Die Hauptstadt von … ist Paris.', b: 'Frankreich' }));
    expect(pairs).toContainEqual(expect.objectContaining({ a: 'Die Hauptstadt von Frankreich ist [Stadt].', b: 'Paris' }));
    expect(clozeQuestion('{{c1::A}} und {{c2::B}}', 2)).toBe('A und …');
    expect(learnWords(all)).toContainEqual(expect.objectContaining({ word: 'Frankreich' }));
    const estimates = deriveItems(all, 'estimate', rng());
    expect(estimates).toContainEqual(expect.objectContaining({ question: 'In welchem Jahr: Mauerfall?', value: 1989 }));
    const many = Array.from({ length: 7 }, (_, i) => ({ kind: 'event' as const, id: `e${i}`, event: `E${i}`, rank: 7 - i, series: 'Reihe' }));
    const series = eventSeries(many, rng(), 5);
    expect(series).toHaveLength(1);
    expect(series[0]!.events).toHaveLength(5);
    const ranks = series[0]!.events.map((e) => e.rank!);
    expect([...ranks].sort((x, y) => x - y)).toEqual(ranks);
  });

  it('Steckbrief → Auswahlfrage', () => {
    const profiles: LearnItem[] = ['Elefant:6000', 'Löwe:190', 'Zebra:350', 'Hase:3'].map((t, i) => {
      const [name, v] = t.split(':');
      return { kind: 'profile', id: `p${i}`, name: name!, values: [{ label: 'Gewicht', value: Number(v), unit: 'kg', higherWins: true }] };
    });
    const [q] = deriveItems(profiles, 'choice', rng());
    expect(q).toMatchObject({ question: 'Gewicht: Wer hat am meisten?', correct: 'Elefant' });
    expect(q!.wrong).toHaveLength(3);
  });

  it('Falschantworten: keine Dubletten, gleiche Kategorie bevorzugt', () => {
    const pool = [{ text: 'Rhein', category: 'orte' }, { text: 'rhein' }, { text: 'Elbe', category: 'orte' }, { text: 'Fußball', category: 'sport' }, { text: 'Main', category: 'orte' }, { text: 'Oder', category: 'orte' }];
    const d = distractorsFor('Rhein', pool, rng(), 3, 'orte');
    expect(d).toHaveLength(3);
    expect(d).not.toContain('Rhein');
    expect(d).not.toContain('rhein');
    expect(d).not.toContain('Fußball');
  });
});

describe('Option lern', () => {
  it('kodiert und dekodiert jede Lernart verlustfrei', () => {
    const { col, deck } = collection();
    const all = learnItemsOf(col, [deck]);
    for (const kind of ['pair', 'choice', 'estimate', 'event', 'term', 'poll', 'cloze'] as const) {
      const list = all.filter((i) => i.kind === kind);
      const decoded = decodeLearnOption(encodeLearnOption({ name: 'Stoff', kind, items: list as never }));
      expect(decoded?.kind).toBe(kind);
      const strip = (i: LearnItem) => {
        const { noteId: _n, deck: _d, media: _m, tags: _t, ...rest } = i;
        return rest;
      };
      expect(decoded!.items).toEqual(list.map(strip));
    }
  });

  it('behält Schätzfragen ohne Einheit und Bildfragen ohne Text', () => {
    const estimate = { kind: 'estimate' as const, id: 's1', question: 'In welchem Jahr?', value: 1492, unit: '' };
    expect(decodeLearnOption(encodeLearnOption({ name: 'S', kind: 'estimate', items: [estimate] }))!.items).toEqual([estimate]);
    const picture = { kind: 'choice' as const, id: 'b1', question: '', correct: 'Rhein', wrong: ['Elbe'], image: 'fluss.webp' };
    expect(decodeLearnOption(encodeLearnOption({ name: 'B', kind: 'choice', items: [picture] }))!.items).toEqual([picture]);
  });

  it('liefert bei wiederholtem Dekodieren gleiche, aber unabhängige Werte (Zwischenspeicher, PKG-4)', () => {
    const text = encodeLearnOption({ name: 'Paare', kind: 'pair', items: [{ kind: 'pair', id: 'p1', a: 'A', b: 'B' }] });
    const first = decodeLearnOption(text)!;
    first.items.length = 0;
    const second = decodeLearnOption(text)!;
    expect(second.items).toHaveLength(1);
    expect(decodeLearnOption(text)).toEqual(second);
    expect(decodeLearnOption('{')).toBeNull();
    expect(decodeLearnOption('{')).toBeNull();
  });

  it('bleibt unter der Höchstlänge und weist Unbrauchbares ab', () => {
    const many = Array.from({ length: 300 }, (_, i) => ({ kind: 'pair' as const, id: `n${i}`, a: `Frage ${i} ${'x'.repeat(80)}`, b: `Antwort ${i}` }));
    const text = encodeLearnOption({ name: 'Viel', kind: 'pair', items: many });
    expect(text.length).toBeLessThanOrEqual(LEARN_OPTION_MAX);
    expect(decodeLearnOption(text)!.items.length).toBeGreaterThan(50);
    expect(decodeLearnOption('')).toBeNull();
    expect(decodeLearnOption('{')).toBeNull();
    expect(decodeLearnOption(JSON.stringify({ n: 'x', k: 'unbekannt', e: [] }))).toBeNull();
    expect(decodeLearnOption(JSON.stringify({ n: 'x', k: 'pair', e: [['a', 'nur A']] }))).toBeNull();
    expect(decodeLearnOption(JSON.stringify({ n: 'x', k: 'pair', e: [['a', 'A', 'B'], ['a', 'A2', 'B2'], [5, 'x', 'y']] }))!.items).toHaveLength(1);
    expect(decodeLearnOption(JSON.stringify({ n: 'x', k: 'estimate', e: [['a', 'Wie viel?', 'viel']] }))).toBeNull();
  });

  it('die Prüfung der Option läuft in resolveOptions – derselbe Decoder im Browser und auf dem Server', () => {
    const spec = learnOptionSpec(['pair'], 2);
    const mod = { options: [spec] } as unknown as GameModule<unknown, unknown>;
    const good = encodeLearnOption({ name: 'P', kind: 'pair', items: [{ kind: 'pair', id: 'a', a: '1', b: '2' }, { kind: 'pair', id: 'b', a: '3', b: '4' }] });
    const tooFew = encodeLearnOption({ name: 'P', kind: 'pair', items: [{ kind: 'pair', id: 'a', a: '1', b: '2' }] });
    const wrongKind = encodeLearnOption({ name: 'P', kind: 'poll', items: [{ kind: 'poll', id: 'a', question: '?', answers: ['x', 'y'] }, { kind: 'poll', id: 'b', question: '?', answers: ['x', 'y'] }] });
    expect(resolveOptions(mod, { lern: good }).lern).toBe(good);
    expect(resolveOptions(mod, { lern: tooFew }).lern).toBe('');
    expect(resolveOptions(mod, { lern: wrongKind }).lern).toBe('');
    expect(resolveOptions(mod, { lern: 'kaputt' }).lern).toBe('');
  });
});

describe('Merkkasten (#1134)', () => {
  function factBox(): { col: AnkiCollection } {
    let col = emptyCollection();
    col = { ...col, notetypes: [...col.notetypes, ...BUB_LEARN_NOTETYPES] };
    col = addNote(col, {
      notetypeId: BUB_FACT_BOX_NOTETYPE.id,
      deckId: col.decks[0]!.id,
      fields: ['Beim {{c1::Kürzen}} dividiert man {{c2::Zähler und Nenner}} durch dieselbe Zahl.', 'Brüche kürzen', '\\(\\frac{6}{8} = \\frac{3}{4}\\)', '', 'Buch S. 16'],
      tags: ['niveau::m', 'stufe::2'],
    }, 1_700_000_000_000).col;
    return { col };
  }

  it('ist ein Lückentext-Notiztyp mit Merksatz, Titel, Beispiel, Bild und Quelle', () => {
    expect(BUB_FACT_BOX_NOTETYPE.type).toBe(1);
    expect(BUB_FACT_BOX_NOTETYPE.flds.map((f) => f.name)).toEqual(['Merksatz', 'Titel', 'Beispiel', 'Bild', 'Quelle']);
    expect(suggestMapping(BUB_FACT_BOX_NOTETYPE)).toEqual({ kind: 'cloze', fields: { text: 0, info: 2, title: 1, source: 4 } });
  });

  it('wird als Lückentext mit Titel und Quelle gelesen', () => {
    const { col } = factBox();
    const [item] = learnItemsOf(col, [col.decks[0]!.id]);
    expect(item).toMatchObject({ kind: 'cloze', title: 'Brüche kürzen', source: 'Buch S. 16', level: 2, gaps: [{ n: 1, answer: 'Kürzen' }, { n: 2, answer: 'Zähler und Nenner' }] });
    expect(item!.kind === 'cloze' && item.info).toContain('frac');
  });

  it('leitet Paare, Begriffe und Auswahlfragen mit dem Titel als Vorspann ab', () => {
    const { col } = factBox();
    const items = learnItemsOf(col, [col.decks[0]!.id]);
    const pairs = deriveItems(items, 'pair', rng());
    expect(pairs.map((p) => p.a)).toEqual(['Brüche kürzen: Beim … dividiert man Zähler und Nenner durch dieselbe Zahl.', 'Brüche kürzen: Beim Kürzen dividiert man … durch dieselbe Zahl.']);
    expect(deriveItems(items, 'term', rng()).map((t) => t.term)).toEqual(['Kürzen', 'Zähler und Nenner']);
    expect(deriveItems(items, 'choice', rng())).toHaveLength(2);
  });

  it('zeigt vorn den Titel und die verdeckte Lücke, hinten den ganzen Merkkasten mit Beispiel und Quelle', () => {
    const { col } = factBox();
    const note = col.notes[0]!;
    const front = renderCardSide(col, note, 0, 'question').html;
    const back = renderCardSide(col, note, 0, 'answer').html;
    expect(front).toContain('Brüche kürzen');
    expect(front).not.toContain('Kürzen</span>');
    expect(front).toContain('Zähler und Nenner');
    expect(back).toContain('Kürzen');
    expect(back).toContain('Beispiel');
    expect(back).toContain('Buch S. 16');
  });

  it('übersteht die Option lern mit Titel und Quelle', () => {
    const { col } = factBox();
    const items = learnItemsOf(col, [col.decks[0]!.id]);
    const decoded = decodeLearnOption(encodeLearnOption({ name: 'Brüche', kind: 'cloze', items: items.filter((i) => i.kind === 'cloze') }));
    expect(decoded?.items[0]).toMatchObject({ kind: 'cloze', title: 'Brüche kürzen', source: 'Buch S. 16' });
  });
});
