import { describe, expect, it } from 'vitest';
import {
  addNote,
  BUB_LEARN_NOTETYPES,
  BUB_TASK_NOTETYPE,
  compileTemplate,
  decodeLearnOption,
  deriveItems,
  emptyCollection,
  encodeLearnOption,
  evaluate,
  formatRational,
  instantiate,
  instantiateMany,
  learnItemsOf,
  nearbyAnswers,
  parseCondition,
  checkCondition,
  checkTypedAnswer,
  fractionToTex,
  mathToPlain,
  rationalToTex,
  texifyFractions,
  parseRational,
  rat,
  renderCardSide,
  Rng,
  templateExample,
  templateProblem,
  type TaskItem,
} from '../src';

const rng = (seed = 's') => Rng.fromSeed(seed, 'mathe');
const fmt = (s: string) => {
  const r = parseRational(s);
  return r ? formatRational(r) : null;
};

describe('Brüche (#1127)', () => {
  it('liest Schreibweisen von Schülerinnen und Schülern', () => {
    expect(parseRational('3/4')).toEqual(rat(3, 4));
    expect(parseRational('6/8')).toEqual(rat(3, 4));
    expect(parseRational('0,75')).toEqual(rat(3, 4));
    expect(parseRational('0.75')).toEqual(rat(3, 4));
    expect(parseRational('75 %')).toEqual(rat(3, 4));
    expect(parseRational('1 1/2')).toEqual(rat(3, 2));
    expect(parseRational('−1 1/2')).toEqual(rat(-3, 2));
    expect(parseRational('−2')).toEqual(rat(-2));
    expect(parseRational('-2/3')).toEqual(rat(-2, 3));
    expect(parseRational('3/0')).toBeNull();
    expect(parseRational('drei')).toBeNull();
    expect(parseRational('1.000')).toBeNull();
  });

  it('schreibt in allen Formaten', () => {
    expect(formatRational(rat(3, 4))).toBe('3/4');
    expect(formatRational(rat(-3, 4))).toBe('−3/4');
    expect(formatRational(rat(7, 4), 'gemischt')).toBe('1 3/4');
    expect(formatRational(rat(-7, 4), 'gemischt')).toBe('−1 3/4');
    expect(formatRational(rat(3, 4), 'dezimal')).toBe('0,75');
    expect(formatRational(rat(1, 8), 'dezimal')).toBe('0,125');
    expect(formatRational(rat(2, 3), 'dezimal')).toBe('≈ 0,667');
    expect(formatRational(rat(3, 4), 'prozent')).toBe('75 %');
    expect(formatRational(rat(6), 'bruch')).toBe('6');
    expect(fmt('2,50')).toBe('5/2');
  });
});

describe('Ausdrücke (#1127)', () => {
  it('rechnet exakt mit Vorrang und Klammern', () => {
    expect(evaluate('2 + 3 · 4')).toEqual(rat(14));
    expect(evaluate('(2 + 3) * 4')).toEqual(rat(20));
    expect(evaluate('1/3 + 1/6')).toEqual(rat(1, 2));
    expect(evaluate('3/4 : 3/8')).toEqual(rat(2));
    expect(evaluate('−2^2')).toEqual(rat(-4));
    expect(evaluate('2,5 · 4')).toEqual(rat(10));
    expect(evaluate('ggT(12; 18) + kgV(4, 6)')).toEqual(rat(18));
    expect(evaluate('a/n + b/n', { a: rat(2), b: rat(3), n: rat(7) })).toEqual(rat(5, 7));
  });

  it('meldet Fehler auf Deutsch statt zu werfen wie eval', () => {
    expect(() => evaluate('2 +')).toThrow(/zu früh/);
    expect(() => evaluate('alert(1)')).toThrow(/Unbekannte Funktion/);
    expect(() => evaluate('1 / 0')).toThrow(/null/);
    expect(() => evaluate('x')).toThrow(/Unbekannte Variable/);
  });

  it('prüft Bedingungen', () => {
    const scope = { a: rat(3), n: rat(8) };
    expect(checkCondition(parseCondition('a < n'), scope)).toBe(true);
    expect(checkCondition(parseCondition('ggT(a; n) = 1'), scope)).toBe(true);
    expect(checkCondition(parseCondition('a ≥ n'), scope)).toBe(false);
    expect(checkCondition(parseCondition('ganz(n/a) ≠ 1'), scope)).toBe(true);
    expect(() => parseCondition('a + n')).toThrow(/ohne Vergleich/);
  });
});

describe('Aufgabenvorlagen (#1127)', () => {
  const sameDen = { prompt: '{a}/{n} + {b}/{n}', variables: 'a: 1..9; b: 1..9; n: 3..12', solution: '(a+b)/n', conditions: 'a + b < n' };

  it('erzeugen Aufgaben, die die Bedingungen erfüllen, mit richtiger Lösung', () => {
    const t = compileTemplate(sameDen);
    for (let i = 0; i < 50; i++) {
      const task = instantiate(t, rng(`x${i}`))!;
      const { a, b, n } = task.scope as Record<string, ReturnType<typeof rat>>;
      expect(a!.n + b!.n).toBeLessThan(n!.n);
      expect(task.prompt).toBe(`\\(\\frac{${a!.n}}{${n!.n}}\\) + \\(\\frac{${b!.n}}{${n!.n}}\\)`);
      expect(task.value).toEqual(rat(a!.n + b!.n, n!.n));
    }
  });

  it('sind mit demselben Seed gleich, mit anderem verschieden', () => {
    const t = compileTemplate(sameDen);
    expect(instantiate(t, rng('a'))!.prompt).toBe(instantiate(t, rng('a'))!.prompt);
    expect(new Set(instantiateMany(t, rng('b'), 6).map((x) => x.prompt)).size).toBe(6);
  });

  it('kennen Auswahl, Schritte, berechnete Variablen und Formate', () => {
    const percent = compileTemplate({ prompt: '{p} % von {g}', variables: 'p: 10|20|25|50\ng: 20..400 schritt 20', solution: 'p/100 · g', conditions: 'ganz(p · g / 100) = 1' });
    const task = instantiate(percent, rng())!;
    expect(task.prompt).toMatch(/^(10|20|25|50) % von \d+$/);
    expect(task.value.d).toBe(1);
    const dec = compileTemplate({ prompt: '{x:dezimal} · 10', variables: 'x: 0,1..0,9 schritt 0,1', solution: 'x · 10', format: 'dezimal' });
    const d = instantiate(dec, rng())!;
    expect(d.prompt).toMatch(/^0,\d · 10$/);
    expect(d.answer).toMatch(/^\d$/);
    const calc = compileTemplate({ prompt: '{s} − {a}', variables: 'a: 1..9; b: 1..9; s = a + b', solution: 'b' });
    expect(instantiate(calc, rng())!.value.n).toBeGreaterThan(0);
    const mixed = compileTemplate({ prompt: '{a}/{n}', variables: 'a: 5..9; n: 2..4', solution: 'a/n', format: 'gemischt', conditions: 'ganz(a/n) = 0' });
    expect(instantiate(mixed, rng())!.answer).toMatch(/^\d \d\/\d$/);
  });

  it('setzt negative Zahlen nach Rechenzeichen in Klammern', () => {
    const t = compileTemplate({ prompt: '{a} − {b}', variables: 'a: -5..-1; b: -5..-1', solution: 'a - b' });
    expect(instantiate(t, rng())!.prompt).toMatch(/^−\d − \(−\d\)$/);
  });

  it('melden fehlerhafte Vorlagen verständlich', () => {
    expect(templateProblem({ prompt: '{a}', variables: 'a: 1..3', solution: 'b' }, rng())).toMatch(/unbekannte Variable „b“/);
    expect(templateProblem({ prompt: '{a}', variables: 'a 1..3', solution: 'a' }, rng())).toMatch(/ohne „:“/);
    expect(templateProblem({ prompt: '{a}', variables: 'a: 1..3', solution: 'a', conditions: 'a > 5' }, rng())).toMatch(/Keine Belegung/);
    expect(templateProblem({ prompt: '{a}', variables: 'a: 1..3', solution: 'a', format: 'römisch' }, rng())).toMatch(/Format/);
    expect(templateProblem(sameDen, rng())).toBeNull();
  });

  it('liefern ein festes Beispiel für Anki', () => {
    expect(templateExample(sameDen, rng('fest'))).toEqual(templateExample(sameDen, rng('fest')));
    expect(templateExample({ prompt: '{a}', variables: '', solution: 'a' }, rng())).toBeNull();
  });

  it('Falschantworten in der Nähe sind verschieden, nie die Lösung und im selben Format', () => {
    for (const [value, format] of [
      [rat(42), 'auto'],
      [rat(5, 7), 'auto'],
      [rat(3, 4), 'dezimal'],
      [rat(3, 4), 'prozent'],
      [rat(7, 4), 'gemischt'],
      [rat(0), 'auto'],
    ] as const) {
      const wrong = nearbyAnswers(value, format, rng(), 3);
      expect(wrong).toHaveLength(3);
      expect(new Set(wrong).size).toBe(3);
      expect(wrong).not.toContain(formatRational(value, format));
      if (format === 'prozent') expect(wrong.every((w) => w.endsWith('%'))).toBe(true);
    }
  });

  it('Große Zahlen: wenige Kandidaten, schnell und trotzdem in der Nähe (#1358)', () => {
    // Früher je Abstand 1 … 15 % des Werts ein Kandidat: bei Milliarden hunderte Millionen – die Seite „Stoffe“ fror ein.
    for (const n of [1_000_000, 4_500_000_000, -2_000_000_000_000]) {
      const start = performance.now();
      const wrong = nearbyAnswers(rat(n), 'auto', rng(), 3);
      expect(performance.now() - start).toBeLessThan(50);
      expect(wrong).toHaveLength(3);
      expect(new Set(wrong).size).toBe(3);
      expect(wrong).not.toContain(formatRational(rat(n), 'auto'));
    }
  });
});

describe('Aufgabenvorlage in der Lernschicht (#1127)', () => {
  function collection() {
    let col = emptyCollection();
    col = { ...col, notetypes: [...col.notetypes, ...BUB_LEARN_NOTETYPES] };
    const add = (fields: string[], tags: string[] = []) => {
      col = addNote(col, { notetypeId: BUB_TASK_NOTETYPE.id, deckId: col.decks[0]!.id, fields: [...fields, '', '', '', ''], tags } /* Bild, Beispiel-Bild (#1190), Werkzeug (#1775), Hinweis */, 1_700_000_000_000 + col.notes.length).col;
    };
    add(['{a}/{n} + {b}/{n}', 'a: 1..9; b: 1..9; n: 3..12', '(a+b)/n', '', 'a + b < n', '', 'Gleichnamige Brüche: Zähler addieren.', '2', 'Brüche', '2/7 + 3/7', '5/7']);
    add(['{a} · {b}', 'a: 2..9<br>b: 2..9', 'a · b', '', '', '', '', '1', 'Einmaleins', '3 · 4', '12']);
    add(['{a}', 'a 1..3', 'a', '', '', '', '', '', '', '', '']); // fehlerhaft: fällt weg
    return col;
  }

  it('liest Vorlagen, fehlerhafte fallen weg', () => {
    const col = collection();
    const items = learnItemsOf(col, [col.decks[0]!.id]);
    expect(items.map((i) => i.kind)).toEqual(['task', 'task']);
    expect(items[0]).toMatchObject({ kind: 'task', level: 2, category: 'Brüche', solution: '(a+b)/n' });
  });

  it('leitet Auswahlfragen, Paare und Schätzfragen mit neuen Zahlen ab', () => {
    const col = collection();
    const items = learnItemsOf(col, [col.decks[0]!.id]);
    const choices = deriveItems(items, 'choice', rng());
    expect(choices).toHaveLength(6);
    for (const c of choices) {
      expect(c.wrong).toHaveLength(3);
      expect(c.wrong).not.toContain(c.correct);
      expect(c.id).toMatch(/#\d$/);
    }
    // Brüche stehen als Formel (#1181); als Klartext lässt sich die Aufgabe nachrechnen.
    expect(evaluate(mathToPlain(choices[0]!.question).replace(/ /g, ''))).toEqual(parseRational(mathToPlain(choices[0]!.correct)));
    expect(deriveItems(items, 'pair', rng())).toHaveLength(6);
    // Nur die ganzzahlige Vorlage taugt zum Schätzen.
    expect(deriveItems(items, 'estimate', rng()).every((e) => e.question.includes('·'))).toBe(true);
  });

  it('übersteht die Option lern; der Server verwirft fehlerhafte Vorlagen', () => {
    const col = collection();
    const items = learnItemsOf(col, [col.decks[0]!.id]) as TaskItem[];
    const decoded = decodeLearnOption(encodeLearnOption({ name: 'Mathe', kind: 'task', items }));
    expect(decoded?.items).toHaveLength(2);
    const broken = encodeLearnOption({ name: 'Mathe', kind: 'task', items: [{ ...items[0]!, solution: 'zz' }] });
    expect(decodeLearnOption(broken)).toBeNull();
  });

  it('zeigt in Anki das feste Beispiel', () => {
    const col = collection();
    const note = col.notes[0]!;
    expect(renderCardSide(col, note, 0, 'question').html).toContain('2/7 + 3/7');
    expect(renderCardSide(col, note, 0, 'answer').html).toContain('5/7');
  });
});

describe('Getippte Antworten (#1129)', () => {
  it('zählen gleichwertige Schreibweisen', async () => {
    const { checkTypedAnswer } = await import('../src');
    expect(checkTypedAnswer('0,75', '3/4')).toBe(true);
    expect(checkTypedAnswer('6/8', '3/4')).toBe(true);
    expect(checkTypedAnswer('75 %', '3/4')).toBe(true);
    expect(checkTypedAnswer('75%', '0,75')).toBe(true);
    expect(checkTypedAnswer('1 1/2', '3/2')).toBe(true);
    expect(checkTypedAnswer('-2', '−2')).toBe(true);
    expect(checkTypedAnswer('0,7', '3/4')).toBe(false);
    expect(checkTypedAnswer('', '3/4')).toBe(false);
    expect(checkTypedAnswer('0,667', '≈ 0,667')).toBe(true);
    expect(checkTypedAnswer('2/3', '≈ 0,667')).toBe(true);
    expect(checkTypedAnswer('0,7', '≈ 0,667')).toBe(false);
    expect(checkTypedAnswer('  Paris ', 'paris')).toBe(true);
  });

  it('mit strict nur in der Form der Lösung', async () => {
    const { checkTypedAnswer } = await import('../src');
    expect(checkTypedAnswer('3/4', '3/4', true)).toBe(true);
    expect(checkTypedAnswer('6/8', '3/4', true)).toBe(false);
    expect(checkTypedAnswer('0,75', '3/4', true)).toBe(false);
    expect(checkTypedAnswer('1 1/2', '1 1/2', true)).toBe(true);
    expect(checkTypedAnswer('3/2', '1 1/2', true)).toBe(false);
    expect(checkTypedAnswer('0,5', '0,5', true)).toBe(true);
    expect(checkTypedAnswer('1/2', '0,5', true)).toBe(false);
    expect(checkTypedAnswer('4', '4', true)).toBe(true);
    expect(checkTypedAnswer('8/2', '4', true)).toBe(false);
  });

  it('Vorlagen mit „!“ im Format verlangen die Form, auch über die Option lern', async () => {
    const { decodeLearnOption } = await import('../src');
    const task: TaskItem = { kind: 'task', id: 'n-9', prompt: '{a}/{b}', variables: 'a: 2..8 schritt 2; b: 10|12', solution: 'a/b', format: 'bruch!' };
    const [c] = deriveItems([task], 'choice', rng());
    expect(c!.strict).toBe(true);
    expect((decodeLearnOption(encodeLearnOption({ name: 'B', kind: 'choice', items: [c!] }))!.items[0] as { strict?: boolean }).strict).toBe(true);
  });
});

describe('Lernstand über die guid (#1131)', () => {
  it('eingebaute Mathe-Spiele melden über guid:<guid> an eine Notiz der eigenen Sammlung', async () => {
    const { applyGameResults, emptyLearnBook } = await import('../src');
    let col = emptyCollection();
    col = { ...col, notetypes: [...col.notetypes, ...BUB_LEARN_NOTETYPES] };
    col = addNote(col, { notetypeId: BUB_TASK_NOTETYPE.id, deckId: col.decks[0]!.id, fields: ['{a}', 'a: 1..3', 'a', '', '', '', '', '', '', '1', '1', '', '', '', ''] }, 1_700_000_000_000).col;
    const guid = col.notes[0]!.guid;
    const now = 1_800_000_000_000;
    expect(applyGameResults(col, emptyLearnBook(Math.floor(now / 1000) - 86_400), [{ row: `guid:${guid}`, sure: true }], now).applied).toBe(1);
    expect(applyGameResults(col, emptyLearnBook(Math.floor(now / 1000) - 86_400), [{ row: 'guid:bub:gibt-es-nicht', sure: true }], now).applied).toBe(0);
  });
});

describe('Formeln in Aufgabenvorlagen (#1181)', () => {
  it('setzt Brüche im Text, lässt LaTeX der Vorlage stehen und füllt Platzhalter in Formeln', () => {
    expect(texifyFractions('2 1/3 + 3/4 = ?')).toBe('\\(2\\frac{1}{3}\\) + \\(\\frac{3}{4}\\) = ?');
    expect(texifyFractions('Am 3.4. sind 1,5/2 km')).toBe('Am 3.4. sind 1,5/2 km');
    expect(texifyFractions('schon \\(\\frac{1}{2}\\) und 1/4')).toBe('schon \\(\\frac{1}{2}\\) und \\(\\frac{1}{4}\\)');
    const t = compileTemplate({ prompt: 'Wie viel ist \\(\\frac{a}{b} \\cdot {c}\\text{ min}\\)?', variables: 'a: 1..3; b = a + 1; c: 2', solution: 'a/b · c', format: 'gemischt' });
    const task = instantiate(t, Rng.fromSeed('t', 'x'))!;
    expect(task.prompt).toMatch(/^Wie viel ist \\\(\\frac\{\d\}\{\d\} \\cdot \{2\}\\text\{ min\}\\\)\?$/);
    expect(fractionToTex('2 1/3')).toBe('\\(2\\frac{1}{3}\\)');
    expect(fractionToTex('−3/4')).toBe('\\(-\\frac{3}{4}\\)');
    expect(fractionToTex('0,75')).toBe('0,75');
    expect(rationalToTex(rat(3, 4), 'prozent')).toBe('75\\,\\%');
  });
  it('prüft getippte Antworten gegen Lösungen in LaTeX', () => {
    expect(checkTypedAnswer('3/4', '\\(\\frac{3}{4}\\)')).toBe(true);
    expect(checkTypedAnswer('0,75', '\\(\\frac{3}{4}\\)')).toBe(true);
    expect(checkTypedAnswer('2 1/3', '\\(2\\frac{1}{3}\\)', true)).toBe(true);
    expect(checkTypedAnswer('6/8', '\\(\\frac{3}{4}\\)', true)).toBe(false);
  });
});
