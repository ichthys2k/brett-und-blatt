import { describe, expect, it } from 'vitest';
import {
  addNote,
  answerToolError,
  BUB_LEARN_NOTETYPES,
  BUB_SENTENCE_FIELDS,
  BUB_SENTENCE_NOTETYPE_ID,
  checkToolShape,
  checkTypedAnswer,
  decodeLearnOption,
  deriveItems,
  emptyCollection,
  encodeLearnOption,
  learnItemsOf,
  mathToPlain,
  mathToSpeech,
  parseAnswerTool,
  parseSentence,
  questionsFromOption,
  rangeLabel,
  reviewSentence,
  Rng,
  SENTENCE_GROUPS,
  sentenceAnswer,
  sentenceCard,
  sentenceProblem,
  sentenceQuestions,
  sentenceSolution,
  sentenceSubmit,
  type ChoiceItem,
  type SentenceQuestion,
  type SentenceSource,
  type SentenceTask,
} from '../src';

/* Im Satz markieren (#2006): Auszeichnung lesen, Fragen ableiten, Werkzeug `satz(…)`, Prüfung und Rückmeldung je Stelle. */

const rng = (seed = 's') => Rng.fromSeed(seed, 'satz');
/** Alle Fragen eines Satzes: Die Ableitung wählt höchstens sechs, über viele Seeds kommen alle vor. */
function all(source: SentenceSource): Map<string, SentenceQuestion> {
  const out = new Map<string, SentenceQuestion>();
  for (let i = 0; i < 60; i++) for (const q of sentenceQuestions(source, rng(`s${i}`))) out.set(q.key, q);
  return out;
}
const toolOf = (q: SentenceQuestion): SentenceTask => {
  const tool = parseAnswerTool(q.tool!);
  if (tool?.kind !== 'satz') throw new Error('kein Satz-Werkzeug');
  return tool.task;
};
const words = (text: string) => parseSentence(text).tokens.map((t) => t.text);
const spans = (text: string) => parseSentence(text).spans.map((s) => [s.code, s.ranges]);

describe('Auszeichnung', () => {
  it('liest Spannen, Bausteine und Satzzeichen', () => {
    const p = parseSentence('[Der alte Hund]{S} [bellt]{P}, [laut].');
    expect(p.tokens.map((t) => t.text)).toEqual(['Der', 'alte', 'Hund', 'bellt,', 'laut.']);
    expect(p.spans).toEqual([
      { code: 'S', ranges: [[0, 2]] },
      { code: 'P', ranges: [[3, 3]] },
      { code: null, ranges: [[4, 4]] },
    ]);
  });

  it('geschachtelte Spannen und zusammengehörige Teile mit +', () => {
    expect(spans('[Der [alte]{Attr} Hund]{S} [hat]{P} [gebellt]{P+}.')).toEqual([
      ['S', [[0, 2]]],
      ['Attr', [[1, 1]]],
      ['P', [[3, 3], [4, 4]]],
    ]);
    expect(spans('[[puellam]{Akk}]{AO} videt')).toEqual([
      ['AO', [[0, 0]]],
      ['Akk', [[0, 0]]],
    ]);
  });

  it('trennt mitten im Wort nur zwischen Buchstaben (l’amour), nicht vor Satzzeichen', () => {
    const p = parseSentence('J’aime [l’]{Art}[amour]{N} !');
    expect(p.tokens).toEqual([
      { text: 'J’aime', space: false },
      { text: 'l’', space: true },
      { text: 'amour', space: false },
      { text: '!', space: true },
    ]);
    expect(rangeLabel(p.tokens, [1, 1])).toBe('l’');
    expect(words('„[Hund]{N}“, sagte er.')).toEqual(['„Hund“,', 'sagte', 'er.']);
  });

  it('liest Kommastellen mit Erklärung, auch direkt hinter einer Kennung', () => {
    expect(parseSentence('Ich weiß{,:Nebensatz mit „dass“} dass{-} er [kommt]{V}{,?} und geht.').gaps).toEqual([
      { after: 1, kind: 'comma', note: 'Nebensatz mit „dass“' },
      { after: 2, kind: 'none' },
      { after: 4, kind: 'optional' },
    ]);
  });

  it.each([
    ['[Der Hund bellt.', /ohne „\]“/],
    ['Der Hund] bellt.', /ohne „\[“/],
    ['Der {N} bellt.', /direkt hinter/],
    ['Der Hu{,}nd bellt.', /hinter einem Wort/],
    ['Der Hund bellt.{,}', /Satzende/],
    ['Der Hund,{,} bellt.', /schon ein Komma/],
    ['[gebellt]{P+} hat er.', /braucht davor/],
    ['Der [,] Hund', /kein Wort/],
    ['', /leer/],
    [`${'Wort '.repeat(50)}`, /zu lang/],
    ['Der | Hund', /nicht erlaubt/],
  ])('meldet Fehler: %s', (text, message) => {
    expect(() => parseSentence(text)).toThrow(message);
  });
});

describe('Kennungen', () => {
  it('jede Kennung gibt es nur einmal, Oberbegriffe und Überschneidungen sind bekannt', () => {
    const codes = Object.values(SENTENCE_GROUPS).flatMap((g) => g.labels.map((l) => l.code));
    expect(new Set(codes).size).toBe(codes.length);
    for (const g of Object.values(SENTENCE_GROUPS)) {
      const own = g.labels.map((l) => l.code);
      expect(g.labels.length).toBeGreaterThanOrEqual(4);
      for (const l of g.labels) for (const ref of [...(l.parent ? [l.parent] : []), ...(l.clash ?? [])]) expect(own, `${l.code} → ${ref}`).toContain(ref);
    }
  });

  it('meldet unbekannte und fremde Kennungen, falsche Aufgaben und unpassende Felder', () => {
    expect(sentenceProblem({ text: '[Hund]{X} bellt', task: 'wortart' })).toMatch(/nicht bekannt/);
    expect(sentenceProblem({ text: '[Hund]{S} bellt', task: 'wortart' })).toMatch(/gehört zur Aufgabe satzglied/);
    expect(sentenceProblem({ text: '[Hund]{N} bellt', task: 'wörter' })).toMatch(/gibt es nicht/);
    expect(sentenceProblem({ text: 'Der Hund bellt', task: 'wortart' })).toMatch(/nichts mit einer Kennung/);
    expect(sentenceProblem({ text: 'Der Hund bellt', task: 'komma' })).toMatch(/keine Kommastelle/);
    expect(sentenceProblem({ text: 'Der{-} [Hund]{N} bellt', task: 'wortart' })).toMatch(/nur bei der Aufgabe komma/);
    expect(sentenceProblem({ text: '[Hund]{N} bellt', task: 'wortart', more: ['x'] })).toMatch(/nur bei der Aufgabe ordnen/);
    expect(sentenceProblem({ text: '[Hund]{A} bellt', task: 'frei', names: ['A=Alpha'] })).toMatch(/mindestens zwei/);
    expect(sentenceProblem({ text: 'Er geht', task: 'ordnen' })).toMatch(/drei Bausteine/);
    expect(sentenceProblem({ text: '[Hund]{N} [bellt]{V}', task: 'wortart' })).toBeNull();
    expect(sentenceQuestions({ text: '[Hund]{X} bellt', task: 'wortart' }, rng())).toEqual([]);
  });
});

describe('Fragen: Wortarten und Satzglieder', () => {
  const dog: SentenceSource = { text: '[Der]{Art} [alte]{Adj} [Hund]{N} [bellt]{V} [laut]{Adj}.', task: 'wortart', info: 'Adjektive beschreiben.' };

  it('„Welche Wortart hat das markierte Wort?“ mit hervorgehobenem Wort', () => {
    const q = all(dog).get('was-3')!;
    expect(q.question).toBe('Welche Wortart hat das markierte Wort? „Der alte 【Hund】 bellt laut.“');
    expect(q.correct).toBe('Nomen');
    expect(q.wrong).toHaveLength(3);
    expect(q.wrong).not.toContain('Nomen');
    expect(q.tool).toBeUndefined();
    expect(q.info).toBe('Adjektive beschreiben. „Der“ = Artikel; „alte“ = Adjektiv; „Hund“ = Nomen; „bellt“ = Verb; „laut“ = Adjektiv.');
    expect(mathToPlain(q.question)).toContain('Der alte »Hund« bellt laut.');
    expect(mathToSpeech(q.question)).toMatch(/Der alte Hund bellt laut\..* Markiert ist: Hund\.$/);
  });

  it('ein Wort gesucht: Antworten sind Wörter des Satzes, Werkzeug wort', () => {
    const q = all(dog).get('finde-N')!;
    expect(q.question).toBe('Welches Wort ist ein Nomen? „Der alte Hund bellt laut.“');
    expect(q.correct).toBe('Hund');
    for (const w of q.wrong) expect(['Der', 'alte', 'bellt', 'laut']).toContain(w);
    expect(q.tool).toBe('satz(wort; -; Der|alte|Hund|bellt|laut.)');
  });

  it('mehrere Wörter gesucht: alle zusammen, Werkzeug woerter', () => {
    const q = all(dog).get('finde-Adj')!;
    expect(q.question).toMatch(/^Welche Wörter sind Adjektive\?/);
    expect(q.correct).toBe('alte, laut');
    expect(q.wrong).toHaveLength(3);
    expect(q.wrong).not.toContain('alte, laut');
    expect(toolOf(q).mode).toBe('woerter');
  });

  it('nie zwei richtige Antworten: Adjektiv gegen Adverb, Ober- gegen Unterbegriff, Mehrfachkennung', () => {
    for (let i = 0; i < 40; i++) {
      for (const q of sentenceQuestions(dog, rng(`a${i}`))) if (q.correct === 'Adjektiv') expect(q.wrong).not.toContain('Adverb');
      const sub: SentenceSource = { text: '[Er]{Pron} [bleibt]{V}{,} [weil]{Subj} [es]{Pron} [regnet]{V}, [und]{Konj} liest.', task: 'wortart' };
      for (const q of sentenceQuestions(sub, rng(`b${i}`))) {
        if (q.correct.startsWith('Subjunktion')) expect(q.wrong).not.toContain('Konjunktion');
        // „weil“ ist auch eine Konjunktion: Beide gehören zur Lösung, nach „Subjunktion“ allein wird nicht gefragt.
        if (q.key === 'finde-Konj') expect(q.correct).toBe('weil, und');
        expect(q.key).not.toBe('finde-Subj');
      }
    }
  });

  it('Satzglied am Stück: ganzer Teil gegen andere Teile; geteiltes Prädikat als Wörter', () => {
    const qs = all({ text: '[Die Lehrerin]{S} [hat]{P} [den Kindern]{DO} [eine Geschichte]{AO} [vorgelesen]{P+}.', task: 'satzglied' });
    expect(qs.get('finde-DO')).toMatchObject({ correct: 'den Kindern' });
    expect(qs.get('finde-DO')!.question).toMatch(/^Welcher Teil des Satzes ist das Dativobjekt\?/);
    expect(toolOf(qs.get('finde-DO')!).mode).toBe('spanne');
    expect(qs.get('was-2')!.question).toContain('Die Lehrerin 【hat】 den Kindern eine Geschichte 【vorgelesen】.');
    expect(qs.get('was-2')!.correct).toBe('Prädikat');
    expect(qs.get('finde-P')).toMatchObject({ correct: 'hat, vorgelesen' });
    expect(qs.get('finde-P')!.question).toMatch(/^Welche Wörter gehören zum Prädikat\?/);
    expect(qs.has('was-5')).toBe(false);
  });

  it('gleiche Wörter im Satz bekommen eine Nummer, auch bei anderer Großschreibung', () => {
    const src: SentenceSource = { text: 'Die [Frau]{Nom} sieht [die]{Akk} Katze, die schläft.', task: 'kasus' };
    const q = all(src).get('finde-Akk')!;
    expect(q.correct).toBe('2. „die“');
    const task = toolOf(q);
    expect(sentenceAnswer(task, [3])).toBe('2. „die“');
    expect(sentenceAnswer(task, [0])).toBe('1. „Die“');
    expect(checkTypedAnswer(sentenceSubmit(task, [3]), q.correct)).toBe(true);
    expect(checkTypedAnswer(sentenceSubmit(task, [5]), q.correct)).toBe(false);
    expect(new Set([q.correct, ...q.wrong]).size).toBe(q.wrong.length + 1);
  });

  it('eigene Kennungen und eigene Frage; genannte Kennungen begrenzen die Antworten', () => {
    const free = all({ text: '[[puellam]{SA} in horto [ludere]{IN}]{AK} Marcus videt.', task: 'frei: Welcher Teil des AcI ist markiert?', names: ['SA=Subjektsakkusativ', 'IN=Infinitiv', 'AK=ganzer AcI'] });
    expect(free.get('was-2')).toMatchObject({ correct: 'Subjektsakkusativ' });
    expect(free.get('was-2')!.question).toMatch(/^Welcher Teil des AcI ist markiert\? „【puellam】/);
    expect(new Set(free.get('was-2')!.wrong)).toEqual(new Set(['Infinitiv', 'ganzer AcI']));
    const latin = all({ text: '[Pater]{N} [magnam]{Adj} [villam]{N} [videt]{V}.', task: 'wortart', names: ['N', 'V', 'Adj', 'Präp'] });
    for (const q of latin.values()) if (q.key.startsWith('was')) for (const w of q.wrong) expect(['Nomen', 'Verb', 'Adjektiv', 'Präposition']).toContain(w);
  });

  it('Vorgabe erscheint als Übersetzung; höchstens sechs Fragen je Satz, gleicher Seed gibt gleiche Fragen', () => {
    const src: SentenceSource = { text: '[Pater]{Nom} [filiae]{Dat} [librum]{Akk} dat.', task: 'kasus', given: 'Der Vater gibt der Tochter das Buch.' };
    expect(all(src).get('was-2')!.question).toBe('In welchem Kasus steht die markierte Stelle? „Pater 【filiae】 librum dat.“ (Übersetzung: „Der Vater gibt der Tochter das Buch.“)');
    expect(sentenceQuestions(dog, rng())).toHaveLength(6);
    expect(sentenceQuestions(dog, rng('x'))).toEqual(sentenceQuestions(dog, rng('x')));
  });
});

describe('Fragen: Kommas', () => {
  const src: SentenceSource = { text: 'Er hofft{,:Nebensatz} dass sie{-} kommt{,:Ende des Nebensatzes} und{-} wartet{,?:freiwillig} und singt.', task: 'komma' };

  it('ganzer Satz und einzelne Stelle; freiwillige Kommas stehen als (,)', () => {
    const qs = all(src);
    const q = qs.get('komma')!;
    expect(q.correct).toBe('Er hofft, dass sie kommt, und wartet(,) und singt.');
    expect(q.question).toContain('„Er hofft dass sie kommt und wartet und singt.“');
    expect(q.question).toContain('freiwillig');
    for (const w of q.wrong) expect(w).toContain('wartet(,)');
    expect(q.info).toContain('Nach „hofft“: Komma (Nebensatz).');
    const place = qs.get('stelle-1')!;
    expect(place.question).toContain('„Er hofft dass sie kommt, und wartet(,) und singt.“');
    expect(place.correct).toBe('nach „hofft“');
    expect(qs.get('stelle-2')!.correct).toBe('nach „kommt“');
  });

  it('das Werkzeug nimmt den Satz mit und ohne freiwilliges Komma, aber kein falsches', () => {
    const q = all(src).get('komma')!;
    const task = toolOf(q);
    for (const level of ['streng', 'normal', 'locker'] as const) {
      expect(checkTypedAnswer(sentenceSubmit(task, [1, 4]), q.correct, false, undefined, level)).toBe(true);
      expect(checkTypedAnswer(sentenceSubmit(task, [1, 4, 6]), q.correct, false, undefined, level)).toBe(true);
      expect(checkTypedAnswer(sentenceSubmit(task, [1]), q.correct, false, undefined, level)).toBe(false);
      expect(checkTypedAnswer(sentenceSubmit(task, [1, 3, 4]), q.correct, false, undefined, level)).toBe(false);
    }
    expect(sentenceSubmit(task, [1, 4]).length).toBeLessThanOrEqual(40);
  });

  it('Satz ohne Komma: der unveränderte Satz ist richtig', () => {
    const qs = all({ text: 'Am nächsten Morgen{-} fuhren wir{-} mit dem Zug nach Stuttgart.', task: 'komma' });
    const q = qs.get('komma')!;
    expect(q.correct).toBe('Am nächsten Morgen fuhren wir mit dem Zug nach Stuttgart.');
    expect(q.wrong).toHaveLength(3);
    expect(q.wrong.every((w) => w.includes(','))).toBe(true);
    expect([...qs.keys()]).toEqual(['komma']);
    expect(checkTypedAnswer(sentenceSubmit(toolOf(q), []), q.correct)).toBe(true);
  });
});

describe('Fragen: Ordnen', () => {
  const src: SentenceSource = {
    text: 'Gestern sind wir [mit dem Rad] [zum See] gefahren.',
    task: 'ordnen',
    more: ['Wir sind gestern mit dem Rad zum See gefahren.', '! Gestern wir sind mit dem Rad zum See gefahren.', '- geradelt'],
  };

  it('mischt Bausteine samt Ablenkern; falsche Sätze sind nie eine richtige Reihenfolge', () => {
    for (let i = 0; i < 30; i++) {
      const [q] = sentenceQuestions(src, rng(`o${i}`));
      expect(q!.correct).toBe('Gestern sind wir mit dem Rad zum See gefahren.');
      expect(q!.wrong).toHaveLength(3);
      expect(q!.wrong).toContain('Gestern wir sind mit dem Rad zum See gefahren.');
      expect(q!.wrong).not.toContain('Wir sind gestern mit dem Rad zum See gefahren.');
      expect(q!.question).toContain('mit dem Rad');
      expect(q!.question).toContain('geradelt');
      expect(q!.question).toContain('Nicht alle Bausteine passen.');
    }
  });

  it('das Werkzeug nimmt jede angegebene Reihenfolge, sonst keine', () => {
    const [q] = sentenceQuestions(src, rng());
    const task = toolOf(q!);
    const at = (...texts: string[]) => texts.map((t) => task.tokens.findIndex((x) => x.text === t));
    const ok = (...texts: string[]) => checkTypedAnswer(sentenceSubmit(task, at(...texts)), q!.correct);
    expect(ok('Gestern', 'sind', 'wir', 'mit dem Rad', 'zum See', 'gefahren')).toBe(true);
    expect(ok('wir', 'sind', 'Gestern', 'mit dem Rad', 'zum See', 'gefahren')).toBe(true);
    expect(ok('Gestern', 'wir', 'sind', 'mit dem Rad', 'zum See', 'gefahren')).toBe(false);
    expect(ok('Gestern', 'sind', 'wir', 'mit dem Rad', 'zum See', 'geradelt')).toBe(false);
    expect(q!.tool).not.toContain('Gestern sind wir');
  });

  it('Schlusszeichen mit Leerzeichen (Französisch) und Strichpunkt im Satz stören nicht', () => {
    const [q] = sentenceQuestions({ text: '[Où] [vas-tu] [ce soir] ?', task: 'ordnen' }, rng());
    expect(q!.correct).toBe('Où vas-tu ce soir ?');
    const task = toolOf(q!);
    const order = ['Où', 'vas-tu', 'ce soir'].map((t) => task.tokens.findIndex((x) => x.text === t));
    expect(checkTypedAnswer(sentenceSubmit(task, order), q!.correct)).toBe(true);
    const semi = all({ text: 'Er [kam]{V}; sie (Anna) [ging]{V}.', task: 'wortart' }).get('finde-V')!;
    expect(answerToolError(semi.tool!)).toBeNull();
    expect(toolOf(semi).tokens.map((t) => t.text)).toEqual(['Er', 'kam;', 'sie', '(Anna)', 'ging.']);
  });
});

describe('Rückmeldung je Stelle', () => {
  it('Umkehrung der Antwort und Stand je Stelle für jeden Modus', () => {
    const sources: SentenceSource[] = [
      { text: '[Der]{Art} [alte]{Adj} [Hund]{N} [bellt]{V} [laut]{Adj}.', task: 'wortart' },
      { text: '[Der alte Hund]{S} [bellt]{P}, denn [die Katze]{S} [faucht]{P}.', task: 'satzglied' },
      { text: '[Am Abend]{AdvZ} [bellt]{P} [der Hund]{S}.', task: 'satzglied' },
      { text: 'Er hofft{,} dass sie{-} kommt{,?} und wartet.', task: 'komma' },
      { text: 'Gestern sind wir [zum See] gefahren.', task: 'ordnen' },
    ];
    const modes = new Set<string>();
    for (const source of sources)
      for (const q of all(source).values()) {
        if (!q.tool) continue;
        const task = toolOf(q);
        modes.add(task.mode);
        const solution = sentenceSolution(task, q.correct);
        expect(solution, `${q.key}: ${q.correct}`).not.toBeNull();
        expect(sentenceAnswer(task, solution!)).toBe(q.correct);
        expect([...reviewSentence(task, q.correct, solution).values()].every((s) => s === 'right')).toBe(true);
        // Jede angebotene Falschantwort ist auch für die Prüfung falsch.
        for (const w of q.wrong) expect(w).not.toBe(q.correct);
      }
    expect([...modes].sort()).toEqual(['komma', 'ordnen', 'spanne', 'stelle', 'woerter', 'wort']);
  });

  it('nennt falsche und übersehene Stellen; freiwillige Kommas zählen nicht als Fehler', () => {
    const q = all({ text: 'Er hofft{,} dass sie{-} kommt{,?} und wartet.', task: 'komma' }).get('komma')!;
    expect([...reviewSentence(toolOf(q), q.correct, [3, 4])]).toEqual([
      [1, 'missed'],
      [3, 'wrong'],
    ]);
  });
});

describe('Lernschicht', () => {
  const fields = (values: Partial<Record<(typeof BUB_SENTENCE_FIELDS)[number], string>>) => BUB_SENTENCE_FIELDS.map((f) => values[f] ?? '');
  const collection = (rows: string[][]) => {
    let col = emptyCollection();
    col = { ...col, notetypes: [...col.notetypes, ...BUB_LEARN_NOTETYPES] };
    rows.forEach((r, i) => (col = addNote(col, { notetypeId: BUB_SENTENCE_NOTETYPE_ID, deckId: col.decks[0]!.id, fields: r, tags: ['fach::deutsch'] }, 1_700_000_000_000 + i).col));
    return col;
  };
  const items = learnItemsOf(
    collection([
      fields({ Satz: '[Der]{Art} [Hund]{N} [bellt]{V} [laut]{Adj}.', Aufgabe: 'wortart', Stufe: '2', Thema: 'Wortarten' }),
      fields({ Satz: 'Er hofft{,} dass sie{-} kommt.', Aufgabe: 'komma', Erklärung: 'Ein Nebensatz.' }),
      fields({ Satz: '[Sie] [does not] [like] [tea].', Aufgabe: 'ordnen', Weitere: '- do not<br>! Sie like does not tea.', Vorgabe: 'Sie mag keinen Tee.' }),
      fields({ Satz: '[Der{X} Hund', Aufgabe: 'wortart' }),
    ]),
  );

  it('liest den Notiztyp, fehlerhafte Sätze fallen weg', () => {
    expect(items.map((i) => i.kind)).toEqual(['sentence', 'sentence', 'sentence']);
    expect(items[0]).toMatchObject({ level: 2, category: 'Wortarten', task: 'wortart' });
    expect(items[2]).toMatchObject({ more: ['- do not', '! Sie like does not tea.'], given: 'Sie mag keinen Tee.' });
  });

  it('wird zu Auswahlfragen mit eindeutigen Kennungen, nicht zu Paaren, Begriffen oder Schätzfragen', () => {
    const more = [...items, { kind: 'choice' as const, id: 'x', question: '1 + 1?', correct: 'zwei', wrong: [] }];
    const choices = deriveItems(more, 'choice', rng());
    expect(new Set(choices.map((c) => c.id)).size).toBe(choices.length);
    // Falschantworten nur aus dem eigenen Satz
    for (const c of choices.filter((x) => x.id !== 'x')) expect(c.wrong).not.toContain('zwei');
    for (const kind of ['pair', 'term', 'estimate'] as const) expect(deriveItems(items, kind, rng())).toEqual([]);
  });

  it('Option lern: Fragen samt Werkzeug und die Lernart selbst kommen unverändert an; die Quiz-Hülle nimmt sie', () => {
    const choices = deriveItems(items, 'choice', rng());
    const lern = encodeLearnOption({ name: 'Sätze', kind: 'choice', items: choices });
    const back = decodeLearnOption(lern)!.items as ChoiceItem[];
    expect(back.map((c) => [c.question, c.correct, c.wrong, c.tool])).toEqual(choices.map((c) => [c.question, c.correct, c.wrong, c.tool]));
    expect(questionsFromOption({ lern }, rng())!.questions).toHaveLength(choices.length);
    const own = decodeLearnOption(encodeLearnOption({ name: 'Sätze', kind: 'sentence', items: items as never }))!;
    expect(own.items).toHaveLength(3);
    const broken = encodeLearnOption({ name: 'Sätze', kind: 'sentence', items: [{ ...items[0]!, text: '[kaputt' }] as never });
    expect(decodeLearnOption(broken)).toBeNull();
  });

  it('Werkzeug: nur aus Satz-Notizen, unbekannte Modi werden gemeldet; Wörter tippen geht weiter', () => {
    expect(() => checkToolShape('satz', ['wort'])).toThrow(/nur aus Satz-Notizen/);
    expect(answerToolError('satz(gibtsnicht; -; a|b)')).toMatch(/Modus/);
    expect(answerToolError('satz(wort; -; a)')).toMatch(/2 bis 60/);
    expect(checkTypedAnswer('Hund', 'Hund')).toBe(true);
  });
});

describe('Karteikarte für Anki', () => {
  it('Vorder- und Rückseite ohne Auszeichnung', () => {
    expect(sentenceCard({ text: '[Der Hund]{S} [bellt]{P}.', task: 'satzglied' })).toEqual({ front: 'Finde im Satz: Prädikat, Subjekt.\nDer Hund bellt.', back: '„Der Hund“ = Subjekt; „bellt“ = Prädikat.' });
    expect(sentenceCard({ text: 'Er hofft{,:Nebensatz} dass sie kommt.', task: 'komma' })).toEqual({ front: 'Setze die fehlenden Kommas (vielleicht fehlt keines): Er hofft dass sie kommt.', back: 'Er hofft, dass sie kommt.\nNach „hofft“: Komma (Nebensatz).' });
    expect(sentenceCard({ text: '[Sie] [mag] [Tee].', task: 'ordnen' })).toEqual({ front: 'Bilde einen Satz: mag / Sie / Tee', back: 'Sie mag Tee.' });
    expect(sentenceCard({ text: '[x', task: 'komma' })).toBeNull();
  });
});
