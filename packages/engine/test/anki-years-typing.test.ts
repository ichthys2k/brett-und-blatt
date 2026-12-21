import { describe, expect, it } from 'vitest';
import {
  addNote,
  BUB_EVENT_NOTETYPE,
  BUB_FACT_BOX_NOTETYPE,
  BUB_LEARN_NOTETYPES,
  BUB_QUIZ_NOTETYPE,
  BUB_TERM_NOTETYPE,
  checkTypedAnswer,
  checkTypedChoice,
  isNumberAnswer,
  decodeLearnOption,
  deriveItems,
  emptyCollection,
  encodeLearnOption,
  formatYear,
  learnItemsOf,
  mathToSpeech,
  parseEventYear,
  renderCardSide,
  Rng,
  STOCK_BASIC_ID,
  yearText,
  type AnkiCollection,
  type AnkiNotetype,
  type ChoiceItem,
  type EstimateItem,
  type EventItem,
} from '../src';
import { questionsForExport } from '../src/fragenexport';
import { checkExactText, typingRuleOf } from '../src/math';
import { questionsFromOption, typedOption } from '../src/quiz-hull';

/* Jahre vor Christus und strenge Prüfung getippter Antworten (Fachpakete, #2007). */

const collection = (...notes: { type: AnkiNotetype | number; fields: string[]; tags?: string[] }[]): AnkiCollection => {
  let col: AnkiCollection = emptyCollection();
  col = { ...col, notetypes: [...col.notetypes, ...BUB_LEARN_NOTETYPES.filter((n) => !col.notetypes.some((m) => m.id === n.id))] };
  for (const n of notes) {
    const id = typeof n.type === 'number' ? n.type : n.type.id;
    const size = col.notetypes.find((t) => t.id === id)!.flds.length;
    col = addNote(col, { notetypeId: id, deckId: col.decks[0]!.id, fields: [...n.fields, ...Array<string>(size - n.fields.length).fill('')], tags: n.tags ?? [] }).col;
  }
  return col;
};
const rng = () => Rng.fromSeed('jahre', 'test');

describe('Jahre vor Christus', () => {
  it('liest und zeigt Jahre, ein Jahr 0 gibt es nicht', () => {
    for (const text of ['-753', '−753', '753 v. Chr.', '753 v.Chr.', '753 vor Christus']) expect(parseEventYear(text), text).toBe(-753);
    expect(parseEventYear('79 n. Chr.')).toBe(79);
    expect(parseEventYear('1789')).toBe(1789);
    for (const text of ['0', '-0', '', 'um 753', '-753 v. Chr.']) expect(parseEventYear(text), text).toBeNull();
    expect([formatYear(-753), formatYear(1789), yearText('-44'), yearText('800'), yearText('Antike')]).toEqual(['753 v. Chr.', '1789', '44 v. Chr.', '800', 'Antike']);
  });

  const items = learnItemsOf(collection({ type: BUB_EVENT_NOTETYPE, fields: ['Gründung Roms nach der Sage', '-753', '', 'Rom', 'Sage.'] }, { type: BUB_EVENT_NOTETYPE, fields: ['Ermordung Caesars', '-44', '', 'Rom', 'An den Iden des März.'] }, { type: BUB_EVENT_NOTETYPE, fields: ['Bau der Cheopspyramide', '-2600', '', 'Rom', 'Ungefähr.'] }));

  it('Ereignisse behalten das negative Jahr, auch in der Option', () => {
    expect((items as EventItem[]).map((i) => i.year)).toEqual([-753, -44, -2600]);
    expect((decodeLearnOption(encodeLearnOption({ name: 'Rom', kind: 'event', items: items as EventItem[] }))!.items as EventItem[]).map((i) => i.year)).toEqual([-753, -44, -2600]);
  });

  it('Auswahlfragen, Paare und Schätzfragen zeigen „v. Chr.“ und bleiben in derselben Zeitrechnung', () => {
    for (let s = 0; s < 30; s++) {
      for (const q of deriveItems(items, 'choice', Rng.fromSeed('j', String(s))) as ChoiceItem[]) {
        expect(q.wrong).toHaveLength(3);
        for (const a of [q.correct, ...q.wrong]) expect(a).toMatch(/^[1-9]\d* v\. Chr\.$/);
        expect(new Set([q.correct, ...q.wrong]).size).toBe(4);
      }
    }
    expect(JSON.stringify(deriveItems(items, 'pair', rng()))).toContain('"753 v. Chr."');
    const estimate = deriveItems(items, 'estimate', rng())[0] as EstimateItem;
    expect(estimate).toMatchObject({ value: 753, unit: 'v. Chr.', min: 1 });
    expect(estimate.question).toContain('vor Christus');
  });

  it('kein Jahr liegt in der Zukunft', () => {
    const now = learnItemsOf(collection({ type: BUB_EVENT_NOTETYPE, fields: ['Etwas Neues', '2024', '', '', ''] }));
    for (let s = 0; s < 20; s++) for (const q of deriveItems(now, 'choice', Rng.fromSeed('z', String(s))) as ChoiceItem[]) for (const w of q.wrong) expect(Number(w)).toBeLessThanOrEqual(2026);
  });

  it('Lernkarte, Sprechtext und Export zeigen das Jahr lesbar', () => {
    const col = collection({ type: BUB_EVENT_NOTETYPE, fields: ['Gründung Roms', '-753', '', 'Rom', ''] });
    const html = renderCardSide(col, col.notes[0]!, 0, 'answer').html;
    expect(html).toContain('753 v. Chr.');
    expect(html).not.toContain('-753');
    expect(mathToSpeech('Rom wurde 753 v. Chr. gegründet')).toContain('siebenhundertdreiundfünfzig vor Christus');
    expect(mathToSpeech('79 n. Chr.')).toContain('nach Christus');
    const exported = JSON.stringify(questionsForExport(items).questions);
    expect(exported).toContain('753 v. Chr.');
    expect(exported).not.toContain('-753');
  });

  it('getippt gilt das Jahr nur mit „vor Christus“ oder Minus', () => {
    for (const ok of ['753 v. Chr.', '753 v.Chr', '753 vor Christus', '-753']) expect(checkTypedAnswer(ok, '753 v. Chr.'), ok).toBe(true);
    for (const no of ['753', '754 v. Chr.', '753 n. Chr.']) expect(checkTypedAnswer(no, '753 v. Chr.'), no).toBe(false);
  });
});

describe('Strenge Prüfung getippter Antworten (tippen::…)', () => {
  it('liest das Schlagwort; nachsichtig und unbekannt sind der Standard', () => {
    expect(typingRuleOf(['fach::deutsch', 'tippen::genau'])).toBe('genau');
    expect(typingRuleOf(['tippen::akzente'])).toBe('akzente');
    expect(typingRuleOf(['tippen::nachsichtig'])).toBeUndefined();
    expect(typingRuleOf(['tippen::quatsch'])).toBeUndefined();
    expect(typingRuleOf(undefined)).toBeUndefined();
  });

  it('genau: zeichengenau bis auf Leerraum am Rand und Apostrophe', () => {
    expect(checkExactText('  Straße ', 'Straße', 'genau')).toBe(true);
    for (const no of ['Strasse', 'straße', 'Straße.', 'Strase', '']) expect(checkExactText(no, 'Straße', 'genau'), no).toBe(false);
    expect(checkExactText("Let's go", 'Let’s go', 'genau')).toBe(true);
    expect(checkExactText('das  Haus', 'das Haus', 'genau')).toBe(false);
  });

  it('genau: chemische Formeln mit gewöhnlichen Ziffern, Groß-/Kleinschreibung zählt', () => {
    expect(checkTypedAnswer('H2SO4', 'H₂SO₄', false, undefined, 'genau')).toBe(true);
    expect(checkTypedAnswer('Ca2+', 'Ca²⁺', false, undefined, 'genau')).toBe(true);
    expect(checkTypedAnswer('(NH4)2SO4', '(NH₄)₂SO₄', false, undefined, 'genau')).toBe(true);
    expect(checkTypedAnswer('NH42SO4', '(NH₄)₂SO₄', false, undefined, 'genau')).toBe(false);
    expect(checkTypedAnswer('CO', 'Co', false, undefined, 'genau')).toBe(false);
    expect(checkTypedAnswer('h2o', 'H₂O', false, undefined, 'genau')).toBe(false);
  });

  it('akzente: Akzente und Großschreibung zählen, Satzzeichen am Rand nicht', () => {
    expect(checkExactText('l’été', "l'été", 'akzente')).toBe(true);
    expect(checkExactText('Ça va ?', 'Ça va', 'akzente')).toBe(true);
    for (const no of ['l’ete', 'L’été', 'l’étè']) expect(checkExactText(no, 'l’été', 'akzente'), no).toBe(false);
    // Akzent als eigenes Zeichen (zerlegtes Unicode) ist derselbe Buchstabe.
    expect(checkExactText('e\u0301cole', 'école', 'akzente')).toBe(true);
  });

  it('mehrere Lösungen und freie Klammerwörter', () => {
    for (const ok of ['house', 'the house', 'home']) expect(checkExactText(ok, '(the) house / home', 'genau'), ok).toBe(true);
    expect(checkExactText('House', '(the) house / home', 'genau')).toBe(false);
  });

  const col = collection(
    { type: STOCK_BASIC_ID, fields: ['die Schule', 'l’école'], tags: ['tippen::akzente'] },
    { type: STOCK_BASIC_ID, fields: ['essen', 'Essen'], tags: ['tippen::genau'] },
    { type: BUB_QUIZ_NOTETYPE, fields: ['Welche Schreibweise passt: Wir gehen zum …?', 'Essen', 'essen', 'Esen', 'eßen', 'Substantiv.'], tags: ['tippen::genau'] },
    { type: BUB_FACT_BOX_NOTETYPE, fields: ['Nach kurzem Vokal steht {{c1::ss}}, nach langem {{c2::ß}}.', 'ss oder ß'], tags: ['tippen::genau'] },
    { type: BUB_TERM_NOTETYPE, fields: ['Wasser', 'Stoff mit der Formel H₂O'] },
    { type: BUB_TERM_NOTETYPE, fields: ['Natrium', 'Alkalimetall mit dem Zeichen Na'] },
  );
  const items = learnItemsOf(col);

  it('das Schlagwort kommt bei jeder abgeleiteten Auswahlfrage an, mit Hinweis zur Schreibweise', () => {
    const qs = deriveItems(items, 'choice', rng()) as ChoiceItem[];
    const typing = (correct: string) => qs.filter((q) => q.correct === correct).map((q) => q.typing);
    expect(typing('l’école')).toEqual(['akzente']);
    expect(typing('Essen')).toEqual(['genau', 'genau']);
    expect(typing('ß')).toEqual(['genau']);
    expect(typing('Wasser')).toEqual([undefined]);
    expect(qs.find((q) => q.correct === 'l’école')!.form).toContain('Akzenten');
  });

  it('Antworten, die sich nur in der Großschreibung unterscheiden, bleiben verschieden', () => {
    const q = (deriveItems(items, 'choice', rng()) as ChoiceItem[]).find((x) => x.question.startsWith('Welche Schreibweise'))!;
    expect(q.wrong).toEqual(['essen', 'Esen', 'eßen']);
    expect(typedOption({ options: ['essen', 'Essen'], typing: 'genau' }, 'Essen')).toBe(1);
  });

  it('die Regel übersteht die Option und kommt in der Quiz-Hülle an', () => {
    const { questions } = questionsFromOption({ lern: encodeLearnOption({ name: 'T', kind: 'choice', items: deriveItems(items, 'choice', rng()) as ChoiceItem[] }) }, rng())!;
    const q = questions.find((x) => x.options[x.correct] === 'l’école')!;
    expect(q.typing).toBe('akzente');
    expect(checkTypedAnswer('l’ecole', 'l’école')).toBe(true);
    expect(checkTypedAnswer('l’ecole', 'l’école', q.strict, undefined, q.typing)).toBe(false);
  });
});

describe('„Auch richtig“ beim Tippen von Begriffen', () => {
  const col = collection(
    { type: BUB_TERM_NOTETYPE, fields: ['le professeur', 'Person, die unterrichtet', '', '', '', 'le prof<br>la prof'], tags: ['tippen::akzente'] },
    { type: BUB_TERM_NOTETYPE, fields: ['noon', 'Twelve o’clock', '', '', '', 'midday'], tags: ['tippen::genau'] },
    { type: BUB_TERM_NOTETYPE, fields: ['midday', 'Mitte des Tages'] },
    { type: BUB_TERM_NOTETYPE, fields: ['Aufforderung', 'Bitte oder Befehl', '', '', '', 'Imperativ'] },
    { type: BUB_TERM_NOTETYPE, fields: ['Wasser', 'Formel H₂O', '', '', '', 'H₂O'], tags: ['tippen::formel'] },
    { type: BUB_TERM_NOTETYPE, fields: ['Aussage', 'Satz mit Punkt'] },
  );
  const choices = deriveItems(learnItemsOf(col), 'choice', rng()) as ChoiceItem[];
  const { questions } = questionsFromOption({ lern: encodeLearnOption({ name: 'T', kind: 'choice', items: choices }) }, rng())!;
  const check = (correct: string, text: string) => checkTypedChoice(text, questions.find((q) => q.options[q.correct] === correct)!);

  it('zählt Alternativen nach derselben Regel wie die Lösung', () => {
    for (const [correct, text] of [['le professeur', 'le prof'], ['le professeur', 'la prof'], ['noon', 'midday'], ['noon', 'noon'], ['Aufforderung', 'imperativ'], ['Aufforderung', 'Imperatif'], ['Wasser', 'H2O']] as const) expect(check(correct, text), text).toBe(true);
    for (const [correct, text] of [['le professeur', 'Le Prof'], ['noon', 'Midday'], ['noon', 'middai'], ['Aufforderung', 'Aussage'], ['Wasser', 'h2o'], ['midday', 'evening']] as const) expect(check(correct, text), text).toBe(false);
  });

  it('Alternativen sind nie Falschantwort und stehen nicht unter den Antworten', () => {
    for (let i = 0; i < 30; i++) {
      const qs = deriveItems(learnItemsOf(col), 'choice', Rng.fromSeed(`s${i}`, 'auch-richtig')) as ChoiceItem[];
      expect(qs.find((q) => q.correct === 'noon')!.wrong).not.toContain('midday');
      expect(qs.find((q) => q.correct === 'midday')!.wrong).not.toContain('noon');
      expect(qs.every((q) => q.wrong.length === 3)).toBe(true);
    }
  });

  it('erkennt Zahlen als erwartete Antwort (Zifferntastatur)', () => {
    for (const t of ['12', '−3', '3/4', '\\(\\frac{3}{4}\\)', '1 1/2', '0,75', '75 %', '≈ 0,667']) expect(isNumberAnswer(t), t).toBe(true);
    for (const t of ['le prof', '12 m/s', '753 v. Chr.', 'H₂O', '105 R 4', '2x + 1', '']) expect(isNumberAnswer(t), t).toBe(false);
  });
});
