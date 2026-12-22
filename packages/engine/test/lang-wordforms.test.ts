import { describe, expect, it } from 'vitest';
import {
  addNote,
  answerToolError,
  BUB_LEARN_NOTETYPES,
  BUB_WORDFORMS_FIELDS,
  BUB_WORDFORMS_NOTETYPE_ID,
  characterToolLanguage,
  checkExactText,
  checkTypedAnswer,
  decodeLearnOption,
  deriveItems,
  emptyCollection,
  encodeLearnOption,
  ENGLISH_IRREGULAR,
  learnItemsOf,
  parseAnswerTool,
  readWordForms,
  Rng,
  wordFormProblem,
  wordFormQuestions,
  wordFormTableHtml,
  wordFormTables,
  type ChoiceItem,
  type WordFormSource,
} from '../src';

/* Wortformen (#2006): Fragen aus der Notiz und ihr Weg durch die Lernschicht bis zur getippten Antwort. */

const src = (language: string, paradigm: string, word: string, stems = '', rest: Partial<WordFormSource> = {}): WordFormSource => ({ word, language, paradigm, stems, ...rest });
const SAMPLES: WordFormSource[] = [
  src('la', 'nomen-a', 'amica', 'amica, amicae, f', { meaning: 'Freundin' }),
  src('la', 'nomen-kons', 'corpus', 'corpus, corporis, n'),
  src('la', 'adj-3', 'acer', 'acer, acris, acre'),
  src('la', 'pronomen', 'qui'),
  src('la', 'verb-a', 'laudare', 'laudare, laudo, laudavi, laudatum'),
  src('la', 'verb-unreg', 'ferre'),
  src('fr', 'verbe-er', 'préférer', '', { meaning: 'vorziehen' }),
  src('fr', 'verbe-er', "s'appeler"),
  src('fr', 'verbe-irr', 'aller'),
  src('fr', 'adjectif', 'beau'),
  src('fr', 'nom', 'cheval'),
  src('en', 'verb-irr', 'be'),
  src('en', 'verb-reg', 'travel'),
  src('en', 'adjective', 'happy'),
  src('en', 'noun', 'child'),
  src('de', 'verb-stark', 'fahren'),
  src('de', 'verb-schwach', 'einkaufen', 'ein|kaufen, haben'),
  src('de', 'nomen', 'der Mann', 'der Mann, des Mannes, die Männer', { rows: 'bestimmt; unbestimmt' }),
];
const questionsOf = (s: WordFormSource) => wordFormQuestions(readWordForms({ ...s, questions: 'form; bestimmen' }), `g-${s.word}`);

describe('Fragen aus Wortformen', () => {
  for (const s of SAMPLES)
    it(`${s.language} ${s.word}: eindeutig, keine richtige Form unter den falschen`, () => {
      const forms = readWordForms(s);
      const questions = questionsOf(s);
      expect(questions.length).toBeGreaterThan(0);
      expect(new Set(questions.map((q) => q.key)).size).toBe(questions.length);
      const texts = questions.map((q) => q.question);
      expect(texts.filter((t, i) => texts.indexOf(t) !== i)).toEqual([]);
      for (const q of questions) {
        const options = [q.correct, ...q.wrong].map((o) => o.toLowerCase());
        expect(new Set(options).size, q.question).toBe(options.length);
        expect(q.wrong.length, q.question).toBeGreaterThanOrEqual(2);
        expect(q.question.length).toBeLessThanOrEqual(200);
        if (q.kind === 'form') {
          const cell = forms.paradigm.cells.find((c) => c.key === q.key)!;
          for (const w of q.wrong) for (const f of [...cell.forms, ...(cell.also ?? [])]) expect(checkExactText(w, f, 'akzente'), `${q.question} ${w}`).toBe(false);
        } else {
          const valid = q.correct.split(' / ');
          for (const w of q.wrong) for (const l of w.split(' / ')) expect(valid, `${q.question} ${w}`).not.toContain(l);
        }
      }
    });

  it('alle unregelmäßigen Verben ergeben Fragen', () => {
    for (const word of Object.keys(ENGLISH_IRREGULAR)) if (word !== 'can') expect(wordFormProblem(src('en', 'verb-irr', word)), word).toBeNull();
  });

  it('Bestimmen: jede gültige Bestimmung gilt getippt', () => {
    const q = questionsOf(SAMPLES[0]!).find((x) => x.key === 'b-amicae')!;
    expect(q.correct).toBe('Genitiv Singular / Dativ Singular / Nominativ Plural');
    for (const right of ['Genitiv Singular', 'dativ singular', 'Nominativ Plural']) expect(checkTypedAnswer(right, q.correct), right).toBe(true);
    expect(checkTypedAnswer('Akkusativ Singular', q.correct)).toBe(false);
  });

  it('gleiche guid, gleiche Fragen', () => expect(questionsOf(SAMPLES[4]!)).toEqual(questionsOf(SAMPLES[4]!)));
});

describe('Feste Formen und Paradigma „fest“', () => {
  it('überschreibt, ergänzt Varianten und streicht Zellen', () => {
    const forms = readWordForms(src('la', 'nomen-o', 'deus', 'deus, dei, m', { fixed: 'nominativ pl = di / dei\nablativ pl = –' }));
    const cell = (l: string) => forms.cells.find((c) => c.label === l);
    expect(cell('Nominativ Plural')!.forms).toEqual(['di', 'dei']);
    expect(cell('Ablativ Plural')).toBeUndefined();
    expect(cell('Dativ Plural')!.forms).toContain('deis');
  });
  it('„fest“ nimmt beliebige Beschriftungen, auch in anderen Sprachen', () => {
    const s = src('es', 'fest', 'ser', '', { fixed: 'yo, presente = soy; tú, presente = eres; él, presente = es' });
    expect(wordFormProblem(s)).toBeNull();
    // Neben je einer Frage pro Zeile gibt es die ganze Tabelle zum Ausfüllen.
    expect(wordFormQuestions(readWordForms(s), 'x').filter((q) => q.kind !== 'tabelle').map((q) => q.correct)).toEqual(['soy', 'eres', 'es']);
  });
  it('meldet Fehler auf Deutsch', () => {
    expect(wordFormProblem(src('xx', 'nomen-a', 'x'))).toMatch(/Sprache/);
    expect(wordFormProblem(src('la', 'nomen-a', ''))).toMatch(/leer/);
    expect(wordFormProblem(src('la', 'nomen-a', 'amica', 'amica, amicae, f', { questions: 'raten' }))).toMatch(/raten/);
    expect(wordFormProblem(src('la', 'fest', 'odi', '', { fixed: 'odi' }))).toMatch(/Zeilen|erwartet/);
    expect(wordFormProblem(src('la', 'nomen-a', 'amica', 'amica, amicae, f', { fixed: 'quatsch = x' }))).toMatch(/quatsch/);
  });
});

describe('Tabelle', () => {
  it('ordnet nach Kasus und Numerus und maskiert HTML', () => {
    const forms = readWordForms(SAMPLES[0]!);
    const [table] = wordFormTables(forms.cells);
    expect(table!.columns).toEqual(['Singular', 'Plural']);
    expect(table!.rows.map((r) => r.label)).toEqual(['Nominativ', 'Genitiv', 'Dativ', 'Akkusativ', 'Ablativ']);
    expect(wordFormTableHtml(forms)).toContain('<tr><th>Genitiv</th><td>amicae</td><td>amicarum</td></tr>');
    expect(wordFormTableHtml(readWordForms(src('es', 'fest', 'x', '', { fixed: 'a = <b>; c = d' })))).toContain('&lt;b&gt;');
  });
});

describe('Lernschicht', () => {
  type Field = (typeof BUB_WORDFORMS_FIELDS)[number];
  const fields = (values: Partial<Record<Field, string>>) => BUB_WORDFORMS_FIELDS.map((f) => values[f] ?? '');
  const collection = (rows: { fields: string[]; tags: string[] }[]) => {
    let col = emptyCollection();
    col = { ...col, notetypes: [...col.notetypes, ...BUB_LEARN_NOTETYPES] };
    rows.forEach((r, i) => (col = addNote(col, { notetypeId: BUB_WORDFORMS_NOTETYPE_ID, deckId: col.decks[0]!.id, ...r }, 1_700_000_000_000 + i).col));
    return col;
  };
  const col = collection([
    { fields: fields({ Wort: 'amica', Sprache: 'la', Paradigma: 'nomen-a', Stammformen: 'amica, amicae, f', Bedeutung: 'Freundin', Erklärung: 'Feminina der a-Deklination.', Stufe: '2', Thema: 'a-Deklination' }), tags: ['fach::latein', 'tippen::genau'] },
    { fields: fields({ Wort: 'préférer', Sprache: 'fr', Paradigma: 'verbe-er', Reihen: 'présent' }), tags: ['fach::franzoesisch'] },
    { fields: fields({ Wort: 'rex', Sprache: 'la', Paradigma: 'nomen-a', Stammformen: 'rex, regis, m' }), tags: [] },
  ]);
  const items = learnItemsOf(col) as ChoiceItem[];
  const amica = items.filter((i) => i.question.includes('amica'));

  it('macht je Form eine Auswahlfrage mit fester Kennung; fehlerhafte Notizen fallen weg', () => {
    expect(items.every((i) => i.kind === 'choice')).toBe(true);
    expect(items.some((i) => i.question.includes('rex'))).toBe(false);
    expect(new Set(items.map((i) => i.id)).size).toBe(items.length);
    expect(items[0]!.id).toBe(`${col.notes[0]!.guid}#gen-sg`);
    expect(items[0]).toMatchObject({ level: 2, category: 'a-Deklination', info: 'Feminina der a-Deklination.' });
    expect(learnItemsOf(col)).toEqual(items);
  });

  it('prüft getippte Formen streng, Bestimmungen nachsichtig', () => {
    expect(amica.find((i) => i.id.endsWith('#gen-sg'))!.typing).toBe('genau');
    const derived = deriveItems(items, 'choice', Rng.fromSeed('a'));
    const analysis = derived.find((i) => i.id.endsWith('#b-amicae'))!;
    expect(analysis.typing).toBeUndefined();
    expect(analysis.wrong).toHaveLength(3);
    const accent = derived.find((i) => i.id.endsWith('#pr-1s'))!;
    expect(accent).toMatchObject({ correct: 'préfère', typing: 'akzente', tool: 'zeichen(fr)' });
    expect(checkExactText('préfère', accent.correct, accent.typing!)).toBe(true);
    expect(checkExactText('prefere', accent.correct, accent.typing!)).toBe(false);
  });

  it('reist in der Option „lern“ unverändert zu Server und anderen Geräten', () => {
    const picked = deriveItems(items, 'choice', Rng.fromSeed('a')).slice(0, 12);
    const back = decodeLearnOption(encodeLearnOption({ name: 'Wortformen', kind: 'choice', items: picked }))!;
    expect(back.items).toHaveLength(12);
    for (const [i, item] of (back.items as ChoiceItem[]).entries()) expect(item).toMatchObject({ question: picked[i]!.question, correct: picked[i]!.correct, wrong: picked[i]!.wrong, ...(picked[i]!.tool ? { tool: picked[i]!.tool } : {}), ...(picked[i]!.typing ? { typing: picked[i]!.typing } : {}) });
  });

  it('französische Paare mit tippen::akzente bekommen die Zeichenleiste', () => {
    const pair = { id: 'p1', kind: 'pair', a: 'die Schule', b: 'l’école', tags: ['fach::franzoesisch', 'tippen::akzente'] } as const;
    const other = { ...pair, id: 'p2', a: 'Zahl', b: '12' };
    const [a, b] = deriveItems([{ ...pair, tags: [...pair.tags] }, { ...other, tags: [...other.tags] }], 'choice', Rng.fromSeed('a'));
    expect(a!.tool).toBe('zeichen(fr)');
    expect(b!.tool).toBeUndefined();
  });

  it('zeichen(…) ist eine Eingabeform, kein Werkzeug mit Ergebnis', () => {
    expect(characterToolLanguage('zeichen(fr)')).toBe('fr');
    expect(characterToolLanguage('zeichen(xx)')).toBeNull();
    expect(answerToolError('zeichen(fr)')).toBeNull();
    expect(answerToolError('zeichen(xx)')).not.toBeNull();
    expect(parseAnswerTool('zeichen(fr)')).toBeNull();
  });
});
