import { describe, expect, it } from 'vitest';
import {
  addNote,
  answerToolError,
  answerToolResult,
  BUB_LEARN_NOTETYPES,
  BUB_ZONES_FIELDS,
  BUB_ZONES_NOTETYPE,
  BUB_ZONES_NOTETYPE_ID,
  checkToolShape,
  decodeLearnOption,
  deriveItems,
  emptyCollection,
  encodeLearnOption,
  figureSvg,
  learnItemsOf,
  needsImage,
  parseAnswerTool,
  parseFigure,
  renderCardSide,
  Rng,
  toolDrawsImage,
  ZONE_BOARDS,
  zoneCount,
  type AnkiCollection,
  type ChoiceItem,
  type HotspotItem,
  type LearnItem,
} from '../src';

/* Lernart „Bild-Hotspot“ (#2012): Notiztyp, Lesen, Ableiten in Auswahlfragen, Option und Werkzeug `zone`. */

const rng = (seed = 's') => Rng.fromSeed(seed, 'lern');

const PLANT_LABELS = ['Zellwand', 'Zellmembran', 'Zellplasma', 'Zellkern (Nukleus)', 'Vakuole', 'Chloroplast'];

function collection(rows: { fields: string[]; guid?: string }[]): AnkiCollection {
  let col = emptyCollection();
  col = { ...col, notetypes: [...col.notetypes, ...BUB_LEARN_NOTETYPES] };
  const deck = col.decks[0]!.id;
  rows.forEach((r, i) => {
    const added = addNote(col, { notetypeId: BUB_ZONES_NOTETYPE_ID, deckId: deck, fields: r.fields, tags: [] }, 1_700_000_000_000 + i);
    col = { ...added.col, notes: added.col.notes.map((n) => (n === added.note && r.guid ? { ...n, guid: r.guid } : n)) };
  });
  return col;
}

const plantFields = (overrides: Partial<Record<(typeof BUB_ZONES_FIELDS)[number], string>> = {}): string[] => {
  const base: Record<(typeof BUB_ZONES_FIELDS)[number], string> = {
    Occlusion: ZONE_BOARDS.pflanzenzelle!.occlusion,
    Bild: '<img src="figur-pflanzenzelle.svg">',
    Titel: 'Pflanzenzelle',
    Erklärung: 'Eine Pflanzenzelle im Lichtmikroskop.',
    Beschriftungen: PLANT_LABELS.join('<br>'),
    Stufe: '2',
    Thema: 'Zellen',
    ...overrides,
  };
  return BUB_ZONES_FIELDS.map((f) => base[f]);
};

const hotspots = (col: AnkiCollection): HotspotItem[] => learnItemsOf(col).filter((i): i is HotspotItem => i.kind === 'hotspot');

describe('Notiztyp Bildzonen', () => {
  it('ist ein Lückentext-Typ mit den Feldern der Bildverdeckung in Ankis Reihenfolge', () => {
    expect(BUB_ZONES_NOTETYPE.type).toBe(1);
    expect(BUB_ZONES_NOTETYPE.flds.map((f) => f.name)).toEqual([...BUB_ZONES_FIELDS]);
    expect(BUB_ZONES_FIELDS.slice(0, 5)).toEqual(['Occlusion', 'Bild', 'Titel', 'Erklärung', 'Beschriftungen']);
    expect(BUB_LEARN_NOTETYPES).toContain(BUB_ZONES_NOTETYPE);
  });

  it('die Web-App zeichnet die Karte mit Maske, Titel und auf der Rückseite Erklärung und Beschriftungen', () => {
    const col = collection([{ fields: plantFields() }]);
    const note = col.notes[0]!;
    const front = renderCardSide(col, note, 3, 'front', { media: (n: string) => `blob:${n}` });
    expect(front.html).toContain('bub-io');
    expect(front.html).toContain('Pflanzenzelle');
    const back = renderCardSide(col, note, 3, 'back', { media: (n: string) => `blob:${n}` });
    expect(back.html).toContain('Eine Pflanzenzelle im Lichtmikroskop.');
    expect(back.html).toContain('Zellkern (Nukleus)');
  });
});

describe('Lernart hotspot lesen', () => {
  it('learnItemsOf liest den Notiztyp', () => {
    const [item] = hotspots(collection([{ fields: plantFields(), guid: 'bub:biologie:bz-pflanzenzelle' }]));
    expect(item).toMatchObject({ kind: 'hotspot', id: 'bub:biologie:bz-pflanzenzelle', board: 'pflanzenzelle', title: 'Pflanzenzelle', labels: PLANT_LABELS, level: 2, category: 'Zellen' });
    expect(item!.occlusion).toContain('image-occlusion:ellipse');
  });

  it('eine unbekannte Tafel, falsche Zahl der Beschriftungen oder zu wenige Zonen fallen weg', () => {
    const items = hotspots(
      collection([
        { fields: plantFields({ Bild: '<img src="figur-gibtsnicht.svg">' }) },
        { fields: plantFields({ Bild: '🙂' }) },
        { fields: plantFields({ Beschriftungen: PLANT_LABELS.slice(0, 5).join('<br>') }) },
        { fields: plantFields({ Occlusion: ZONE_BOARDS.pflanzenzelle!.occlusion.split('<br>').slice(0, 5).join('<br>') }) },
        { fields: plantFields({ Occlusion: ZONE_BOARDS.pflanzenzelle!.occlusion.replace('{{c6::', '{{c7::') }) },
        { fields: plantFields() },
      ]),
    );
    expect(items).toHaveLength(1);
  });

  it('die Tierzelle mit vier Zonen ist die kleinste erlaubte Tafel', () => {
    expect(zoneCount('tierzelle')).toBe(4);
    const [item] = hotspots(
      collection([
        {
          fields: [ZONE_BOARDS.tierzelle!.occlusion, '<img src="figur-tierzelle.svg">', 'Tierzelle', '', 'Zellmembran<br>Zellplasma<br>Zellkern<br>Mitochondrium', '', ''],
        },
      ]),
    );
    expect(item?.labels).toHaveLength(4);
  });
});

describe('Ableiten in Auswahlfragen', () => {
  const items = hotspots(collection([{ fields: plantFields(), guid: 'bub:biologie:bz-pflanzenzelle' }]));
  const choices = deriveItems(items, 'choice', rng());

  it('ergibt je Zone zwei Fragen mit eindeutigen Kennungen', () => {
    expect(choices).toHaveLength(12);
    expect(new Set(choices.map((c) => c.id)).size).toBe(12);
    expect(choices.map((c) => c.id).slice(0, 2)).toEqual(['bub:biologie:bz-pflanzenzelle#was-1', 'bub:biologie:bz-pflanzenzelle#wo-1']);
  });

  it('„Was ist markiert?“: Bild mit markierter Zone, Antwort die Beschriftung, Falschantworten nur von derselben Tafel', () => {
    for (let n = 1; n <= 6; n++) {
      const c = choices.find((x) => x.id.endsWith(`#was-${n}`))!;
      expect(c.question).toBe('Pflanzenzelle: Was ist markiert?');
      expect(c.image).toBe(`figur:pflanzenzelle(${n})`);
      expect(c.correct).toBe(PLANT_LABELS[n - 1]);
      expect(c.wrong).toHaveLength(3);
      expect(new Set(c.wrong).size).toBe(3);
      for (const w of c.wrong) expect(PLANT_LABELS).toContain(w);
      expect(c.wrong).not.toContain(c.correct);
      expect(c.tool).toBeUndefined();
      expect(parseFigure(c.image!)).not.toBeNull();
    }
  });

  it('„Wo ist …?“: Bild mit allen Nummern, Antwort die Nummer, Werkzeug zone; die Frage nennt den Namen ohne Klammerzusatz', () => {
    const c = choices.find((x) => x.id.endsWith('#wo-4'))!;
    expect(c.question).toBe('Pflanzenzelle: Wo ist der Teil ‚Zellkern‘?');
    expect(c.image).toBe('figur:pflanzenzelle(0)');
    expect(c.correct).toBe('4');
    expect(c.wrong.sort()).toHaveLength(3);
    for (const w of c.wrong) expect(['1', '2', '3', '5', '6']).toContain(w);
    expect(c.tool).toBe('zone(pflanzenzelle)');
    expect(answerToolError(c.tool!)).toBeNull();
  });

  it('Falschantworten kommen nie aus anderen Notizen, auch wenn ein weiteres Paket im Stapel liegt', () => {
    const more: LearnItem[] = [...items, { kind: 'choice', id: 'x', question: 'Was ist 1 + 1?', correct: 'zwei', wrong: ['drei', 'vier', 'fünf'] }];
    for (const c of deriveItems(more, 'choice', rng('t')).filter((x) => x.id.startsWith('bub:'))) {
      expect(c.wrong).toHaveLength(3);
      for (const w of c.wrong) expect([...PLANT_LABELS, '1', '2', '3', '4', '5', '6']).toContain(w);
    }
  });

  it('mit weniger Falschantworten (wrongCount) bleiben es höchstens so viele; gleiche Seeds geben gleiche Fragen', () => {
    const two = deriveItems(items, 'choice', rng(), { wrongCount: 2 });
    expect(two.every((c) => c.wrong.length === 2)).toBe(true);
    expect(deriveItems(items, 'choice', rng('a'))).toEqual(deriveItems(items, 'choice', rng('a')));
  });

  it('Paare, Begriffe, Schätzfragen und Wörter entstehen aus Bildzonen nicht', () => {
    expect(deriveItems(items, 'pair', rng())).toEqual([]);
    expect(deriveItems(items, 'term', rng())).toEqual([]);
    expect(deriveItems(items, 'estimate', rng())).toEqual([]);
    expect(deriveItems(items, 'hotspot', rng())).toHaveLength(1);
  });

  it('needsImage erkennt Fragen mit Bildtafel', () => {
    expect(choices.every(needsImage)).toBe(true);
    expect(needsImage({ kind: 'choice', id: 'a', question: 'q', correct: 'r', wrong: [], image: 'figur:uhr(3; 45)' })).toBe(false);
    expect(needsImage({ kind: 'choice', id: 'a', question: 'q', correct: 'r', wrong: [], image: '🐶' })).toBe(false);
    expect(needsImage({ kind: 'choice', id: 'a', question: 'q', correct: 'r', wrong: [] })).toBe(false);
  });

  it('die Zeichnungen aller Fragen sind gültig', () => {
    for (const c of choices) expect(figureSvg(c.image!), c.id).toContain('<svg');
  });
});

describe('Option lern', () => {
  const choices = deriveItems(hotspots(collection([{ fields: plantFields(), guid: 'bub:biologie:bz-pflanzenzelle' }])), 'choice', rng());

  it('encodeLearnOption und decodeLearnOption lassen die Fragen samt Bild und Werkzeug durch', () => {
    const text = encodeLearnOption({ name: 'Zellen', kind: 'choice', items: choices });
    const back = decodeLearnOption(text)!;
    expect(back.kind).toBe('choice');
    expect(back.items).toHaveLength(12);
    const wo = back.items.find((i) => i.id.endsWith('#wo-2')) as ChoiceItem;
    expect(wo.tool).toBe('zone(pflanzenzelle)');
    expect(wo.image).toBe('figur:pflanzenzelle(0)');
    expect(wo.correct).toBe('2');
  });

  it('ein unbrauchbares Werkzeug fällt weg, die Frage bleibt', () => {
    const bad = choices.map((c) => (c.tool ? { ...c, tool: 'zone(gibtsnicht)' } : c));
    const back = decodeLearnOption(encodeLearnOption({ name: 'Zellen', kind: 'choice', items: bad }))!;
    expect(back.items).toHaveLength(12);
    expect(back.items.every((i) => (i as ChoiceItem).tool === undefined)).toBe(true);
  });

  it('die Lernart selbst geht auch durch die Option; eine unbekannte Tafel fällt weg', () => {
    const [item] = hotspots(collection([{ fields: plantFields() }]));
    const text = encodeLearnOption({ name: 'Zellen', kind: 'hotspot', items: [item!] });
    const back = decodeLearnOption(text)!;
    expect(back.items).toHaveLength(1);
    expect((back.items[0] as HotspotItem).labels).toEqual(PLANT_LABELS);
    const wrongBoard = encodeLearnOption({ name: 'Zellen', kind: 'hotspot', items: [{ ...item!, board: 'gibtsnicht' }] });
    expect(decodeLearnOption(wrongBoard)).toBeNull();
    const wrongCount = encodeLearnOption({ name: 'Zellen', kind: 'hotspot', items: [{ ...item!, labels: PLANT_LABELS.slice(0, 4) }] });
    expect(decodeLearnOption(wrongCount)).toBeNull();
  });
});

describe('Werkzeug zone', () => {
  it('ist gültig für eingebaute Tafeln und liefert kein festes Ergebnis', () => {
    expect(answerToolError('zone(pflanzenzelle)')).toBeNull();
    expect(answerToolError('zone(tierzelle)')).toBeNull();
    const tool = parseAnswerTool('zone(pflanzenzelle)')!;
    expect(tool).toEqual({ kind: 'zone', task: { board: 'pflanzenzelle' } });
    expect(answerToolResult(tool)).toBe('');
  });

  it('meldet Fehler bei unbekannter Tafel und falscher Form', () => {
    expect(answerToolError('zone(gibtsnicht)')).toMatch(/Bildtafel/);
    expect(answerToolError('zone()')).toMatch(/Bildtafel/);
    expect(answerToolError('zone(pflanzenzelle; 3)')).toMatch(/Bildtafel/);
    expect(parseAnswerTool('zone(gibtsnicht)')).toBeNull();
  });

  it('entsteht nur aus Bildzonen, nicht in Vorlagen', () => {
    expect(() => checkToolShape('zone', ['pflanzenzelle'])).toThrow(/nur aus Bildzonen/);
  });

  it('toolDrawsImage: nur die Zonen-Tafel zeichnet ihr Bild selbst', () => {
    expect(toolDrawsImage('zone(pflanzenzelle)')).toBe(true);
    expect(toolDrawsImage('malkreuz(23; 14)')).toBe(false);
    expect(toolDrawsImage(undefined)).toBe(false);
  });
});
