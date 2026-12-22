import { describe, expect, it } from 'vitest';
import {
  addNote,
  BUB_LEARN_NOTETYPES,
  BUB_TASK_NOTETYPE,
  checkTypedAnswer,
  compileTemplate,
  deriveItems,
  emptyCollection,
  evaluate,
  formatMoney,
  formatRational,
  groupDigits,
  instantiate,
  instantiateMany,
  isComparisonOptions,
  learnItemsOf,
  nearbyAnswers,
  NUMBER_FORMATS,
  parseComparisonSign,
  parseRational,
  rat,
  rationalToTex,
  Rng,
  templateExample,
  templateProblem,
  trapAnswers,
  writtenForm,
  type NumberFormat,
  type Rational,
} from '../src';

/* Formate geld, gegliedert und zeichen (#1387). */

const rng = (seed = 's') => Rng.fromSeed(seed, 'formate');
const NNBSP = ' ';

describe('Format geld (#1387)', () => {
  it('schreibt genau zwei Nachkommastellen mit Komma', () => {
    expect(formatRational(rat(403, 10), 'geld')).toBe('40,30');
    expect(formatRational(rat(5), 'geld')).toBe('5,00');
    expect(formatRational(rat(-5, 2), 'geld')).toBe('−2,50');
    expect(formatRational(rat(0), 'geld')).toBe('0,00');
    expect(formatRational(rat(7, 100), 'geld')).toBe('0,07');
    expect(formatRational(rat(-7, 100), 'geld')).toBe('−0,07');
    expect(formatRational(rat(12345), 'geld')).toBe(`12${NNBSP}345,00`);
    expect(formatRational(rat(9999), 'geld')).toBe('9999,00');
    expect(formatRational(rat(123456789, 100), 'geld')).toBe(`1${NNBSP}234${NNBSP}567,89`);
  });

  it('rundet kaufmännisch auf Cent, ohne „≈“', () => {
    expect(formatMoney(rat(10, 3))).toBe('3,33');
    expect(formatMoney(rat(20, 3))).toBe('6,67');
    expect(formatMoney(rat(1, 200))).toBe('0,01'); // ein halber Cent rundet auf
    expect(formatMoney(rat(-1, 200))).toBe('−0,01');
    expect(formatMoney(rat(1, 300))).toBe('0,00');
    expect(formatMoney(rat(-1, 300))).toBe('0,00'); // kein „−0,00“
    expect(formatMoney(rat(2345, 1000))).toBe('2,35');
    expect(formatMoney(rat(-2345, 1000))).toBe('−2,35');
  });

  it('als LaTeX mit {,} und \\, zwischen den Gruppen', () => {
    expect(rationalToTex(rat(403, 10), 'geld')).toBe('40{,}30');
    expect(rationalToTex(rat(-5, 2), 'geld')).toBe('-2{,}50');
    expect(rationalToTex(rat(12345), 'geld')).toBe('12\\,345{,}00');
  });

  it('getippte Antworten: gleichwertig zählt, mit „geld!“ nur Komma und zwei Stellen', () => {
    for (const input of ['40,3', '40,30', '40.30', '40.3', '40,30 €', '40,3€', '40,30 Euro', '40,300']) expect(checkTypedAnswer(input, '40,30'), input).toBe(true);
    for (const input of ['40,03', '403', '40', '4,03', '']) expect(checkTypedAnswer(input, '40,30'), input).toBe(false);
    expect(checkTypedAnswer('40,30', '40,30', true)).toBe(true);
    expect(checkTypedAnswer('40,30 €', '40,30', true)).toBe(true);
    for (const input of ['40,3', '40.30', '40,300', '403/10']) expect(checkTypedAnswer(input, '40,30', true), input).toBe(false);
    expect(checkTypedAnswer('5', '5,00')).toBe(true);
    expect(checkTypedAnswer('5', '5,00', true)).toBe(false);
    expect(checkTypedAnswer('5,00', '5,00', true)).toBe(true);
    expect(checkTypedAnswer('-2,5', '−2,50')).toBe(true);
    expect(checkTypedAnswer('−2,50', '−2,50', true)).toBe(true);
    expect(checkTypedAnswer('12345', `12${NNBSP}345,00`)).toBe(true);
    expect(checkTypedAnswer('12 345,00', `12${NNBSP}345,00`, true)).toBe(true);
    expect(checkTypedAnswer('12.345,00', `12${NNBSP}345,00`, true)).toBe(true);
  });

  it('„dezimal!“ bleibt wie bisher: jede Dezimalschreibweise zählt, aber kein Bruch', () => {
    expect(checkTypedAnswer('0,5', '0,5', true)).toBe(true);
    expect(checkTypedAnswer('0.5', '0,5', true)).toBe(true);
    expect(checkTypedAnswer('0,50', '0,5', true)).toBe(true);
    expect(checkTypedAnswer('1/2', '0,5', true)).toBe(false);
    expect(checkTypedAnswer('0.5', '0,5')).toBe(true);
  });

  it('Falschantworten im Geldformat: Nachbarn um 0,10 und 1,00, Komma verschoben', () => {
    for (const value of [rat(403, 10), rat(5), rat(0), rat(1, 20), rat(-5, 2), rat(10, 3), rat(12345), rat(99999, 100)]) {
      for (const seed of ['a', 'b', 'c']) {
        const wrong = nearbyAnswers(value, 'geld', rng(seed), 3);
        const correct = formatRational(value, 'geld');
        expect(wrong, correct).toHaveLength(3);
        expect(new Set(wrong).size).toBe(3);
        expect(wrong).not.toContain(correct);
        for (const w of wrong) {
          expect(w, w).toMatch(/^−?\d{1,3}(?: \d{3})*,\d{2}$|^−?\d{1,4},\d{2}$/);
          expect(checkTypedAnswer(w, correct)).toBe(false);
        }
        if (value.n >= 0) expect(wrong.every((w) => !w.startsWith('−'))).toBe(true);
      }
    }
    // Die ersten Kandidaten: ± 0,10, ± 1,00, ·10, :10.
    const all = nearbyAnswers(rat(403, 10), 'geld', rng(), 10);
    expect(all.slice(0, 6).sort()).toEqual(['39,30', '4,03', '40,20', '40,40', '403,00', '41,30'].sort());
  });

  it('Vorlage mit Geld: Lösung, Platzhalter, Fehlerregeln und Beispiel im Geldformat', () => {
    const source = { prompt: '{n} Hefte zu je {p:geld} € kosten zusammen?', variables: 'n: 2..9; p: 0,5..3 schritt 0,05', solution: 'n * p', format: 'geld', errors: 'komma-falsch = n * p * 10; rechenfehler = n * p + 1' };
    expect(templateProblem(source, rng())).toBeNull();
    const template = compileTemplate(source);
    for (const task of instantiateMany(template, rng(), 10)) {
      expect(task.answer).toMatch(/^\d+,\d{2}$/);
      expect(task.prompt).toMatch(/zu je \d+,\d{2} €/);
      for (const trap of trapAnswers(template, task)) {
        expect(trap.text).toMatch(/^\d{1,3}(?: \d{3})*,\d{2}$|^\d{1,4},\d{2}$/);
        expect(trap.text).not.toBe(task.answer);
      }
    }
    expect(templateExample(source, rng())!.answer).toMatch(/^\d+,\d{2}$/);
    expect(compileTemplate({ ...source, format: 'geld!' }).strict).toBe(true);
  });
});

describe('Dreiergruppen (#1387)', () => {
  it('gliedert erst ab fünf Stellen', () => {
    expect(groupDigits('1000')).toBe('1000');
    expect(groupDigits('9999')).toBe('9999');
    expect(groupDigits('10000')).toBe(`10${NNBSP}000`);
    expect(groupDigits('1250000')).toBe(`1${NNBSP}250${NNBSP}000`);
    expect(groupDigits('123456789')).toBe(`123${NNBSP}456${NNBSP}789`);
  });

  it('Format gegliedert: ganze Zahlen gegliedert, Jahreszahlen und Brüche nicht', () => {
    expect(formatRational(rat(1250000), 'gegliedert')).toBe(`1${NNBSP}250${NNBSP}000`);
    expect(formatRational(rat(-12500), 'gegliedert')).toBe(`−12${NNBSP}500`);
    expect(formatRational(rat(2024), 'gegliedert')).toBe('2024');
    expect(formatRational(rat(0), 'gegliedert')).toBe('0');
    expect(formatRational(rat(3, 4), 'gegliedert')).toBe('3/4');
    expect(formatRational(rat(12345, 2), 'gegliedert')).toBe('12345/2');
    expect(rationalToTex(rat(1250000), 'gegliedert')).toBe('1\\,250\\,000');
    expect(rationalToTex(rat(-12500), 'gegliedert')).toBe('-12\\,500');
  });

  it('auto, dezimal und prozent bleiben ungegliedert (bestehende Vorlagen ändern sich nicht)', () => {
    expect(formatRational(rat(1250000))).toBe('1250000');
    expect(formatRational(rat(1250000), 'dezimal')).toBe('1250000');
    expect(formatRational(rat(25001, 2), 'dezimal')).toBe('12500,5');
    expect(formatRational(rat(500), 'prozent')).toBe('50000 %');
  });

  it('liest Zahlen mit und ohne Gliederung', () => {
    for (const input of ['1250000', '1 250 000', `1${NNBSP}250${NNBSP}000`, '1 250 000', '1 250 000', '1.250.000']) expect(parseRational(input), input).toEqual(rat(1250000));
    expect(parseRational('12 500,5')).toEqual(rat(25001, 2));
    expect(parseRational('1.250,5')).toEqual(rat(2501, 2));
    expect(parseRational('−12 500')).toEqual(rat(-12500));
    expect(parseRational('- 12 500')).toEqual(rat(-12500));
    expect(parseRational('12 500 %')).toEqual(rat(125));
    // Mehrdeutig oder falsch gegliedert
    expect(parseRational('1.250')).toBeNull();
    expect(parseRational('1 25')).toBeNull();
    expect(parseRational('12 3456')).toBeNull();
    expect(parseRational('1.25.000')).toBeNull();
    // Unverändert: Dezimalpunkt, gemischte Zahl
    expect(parseRational('1.25')).toEqual(rat(5, 4));
    expect(parseRational('1 1/2')).toEqual(rat(3, 2));
  });

  it('erkennt die Schreibweise gegliederter Zahlen', () => {
    expect(writtenForm('12 500')).toBe('ganz');
    expect(writtenForm('1.250.000')).toBe('ganz');
    expect(writtenForm('12 500,5')).toBe('dezimal');
    expect(writtenForm('1 1/2')).toBe('gemischt');
  });

  it('getippte Antworten mit und ohne Gruppenleerzeichen, auch streng', () => {
    const correct = `1${NNBSP}250${NNBSP}000`;
    for (const input of ['1250000', '1 250 000', '1.250.000', `1${NNBSP}250${NNBSP}000`, '1 250 000']) {
      expect(checkTypedAnswer(input, correct), input).toBe(true);
      expect(checkTypedAnswer(input, correct, true), input).toBe(true);
      expect(checkTypedAnswer(input, '1250000', true), input).toBe(true);
    }
    expect(checkTypedAnswer('125000', correct)).toBe(false);
    expect(checkTypedAnswer('1.250', '1250')).toBe(false);
  });

  it('Platzhalter: gegliedert im Text, mit \\, in Formeln, ungegliedert am Bruchstrich', () => {
    const task = (prompt: string) => instantiate(compileTemplate({ prompt, variables: 'a: 12500', solution: 'a' }), rng())!.prompt;
    expect(task('{a:gegliedert} Einwohner')).toBe(`12${NNBSP}500 Einwohner`);
    expect(task('{a} Einwohner')).toBe('12500 Einwohner');
    expect(task('\\({a:gegliedert} + 1\\)')).toBe('\\({12\\,500} + 1\\)');
    expect(task('{a:gegliedert}/7')).toBe('\\(\\frac{12500}{7}\\)');
    expect(task('3/{a:gegliedert}')).toBe('\\(\\frac{3}{12500}\\)');
    expect(task('{a:geld} €')).toBe(`12${NNBSP}500,00 €`);
  });

  it('Vorlage gegliedert: Lösung und Falschantworten gegliedert', () => {
    const template = compileTemplate({ prompt: '{a:gegliedert} + {b:gegliedert}', variables: 'a: 100000..900000 schritt 1000; b: 10000..90000 schritt 1000', solution: 'a + b', format: 'gegliedert' });
    const task = instantiate(template, rng())!;
    expect(task.answer).toMatch(/^\d{3} \d{3}$/);
    const wrong = nearbyAnswers(task.value, task.format, rng(), 3);
    expect(wrong).toHaveLength(3);
    for (const w of wrong) expect(w).toMatch(/^\d{1,3}( \d{3})+$/);
    expect(wrong).not.toContain(task.answer);
  });
});

describe('Vergleichszeichen (#1387)', () => {
  it('vergleich und sgn in Ausdrücken', () => {
    expect(evaluate('vergleich(3; 5)')).toEqual(rat(-1));
    expect(evaluate('vergleich(5; 5)')).toEqual(rat(0));
    expect(evaluate('vergleich(3/4; 2/3)')).toEqual(rat(1));
    expect(evaluate('sgn(-7/2)')).toEqual(rat(-1));
    expect(evaluate('sgn(0)')).toEqual(rat(0));
    expect(evaluate('Vergleich(a, b)', { a: rat(2), b: rat(1) })).toEqual(rat(1));
    expect(() => evaluate('vergleich(1)')).toThrow();
  });

  it('Format zeichen: Vorzeichen als <, =, >', () => {
    expect(formatRational(rat(-1), 'zeichen')).toBe('<');
    expect(formatRational(rat(0), 'zeichen')).toBe('=');
    expect(formatRational(rat(1), 'zeichen')).toBe('>');
    expect(formatRational(rat(-3, 7), 'zeichen')).toBe('<');
    expect(formatRational(rat(12), 'zeichen')).toBe('>');
    expect(rationalToTex(rat(-1), 'zeichen')).toBe('<');
  });

  it('Falschantworten: immer die beiden anderen Zeichen', () => {
    for (const [value, correct] of [[rat(-1), '<'], [rat(0), '='], [rat(1), '>']] as [Rational, string][]) {
      for (const seed of ['a', 'b', 'c', 'd']) {
        const wrong = nearbyAnswers(value, 'zeichen', rng(seed), 3);
        expect(wrong.sort()).toEqual(['<', '=', '>'].filter((s) => s !== correct).sort());
      }
      expect(nearbyAnswers(value, 'zeichen', rng(), 1)).toHaveLength(1);
    }
  });

  it('liest Zeichen und Wörter, nicht ≤ und ≥', () => {
    expect(parseComparisonSign('<')).toBe('<');
    expect(parseComparisonSign(' > ')).toBe('>');
    expect(parseComparisonSign('&lt;')).toBe('<');
    expect(parseComparisonSign('&gt;')).toBe('>');
    expect(parseComparisonSign('kleiner')).toBe('<');
    expect(parseComparisonSign('ist kleiner als')).toBe('<');
    expect(parseComparisonSign('Größer')).toBe('>');
    expect(parseComparisonSign('groesser als')).toBe('>');
    expect(parseComparisonSign('gleich')).toBe('=');
    expect(parseComparisonSign('ist gleich')).toBe('=');
    expect(parseComparisonSign('≤')).toBeNull();
    expect(parseComparisonSign('≥')).toBeNull();
    expect(parseComparisonSign('≠')).toBeNull();
    expect(parseComparisonSign('<=')).toBeNull();
    expect(parseComparisonSign('kleiner', true)).toBeNull();
  });

  it('getippte Antworten', () => {
    expect(checkTypedAnswer('<', '<')).toBe(true);
    expect(checkTypedAnswer('kleiner', '<')).toBe(true);
    expect(checkTypedAnswer('kleiner', '<', true)).toBe(false);
    expect(checkTypedAnswer('<', '<', true)).toBe(true);
    expect(checkTypedAnswer('>', '<')).toBe(false);
    expect(checkTypedAnswer('=', '<')).toBe(false);
    expect(checkTypedAnswer('≤', '<')).toBe(false);
    expect(checkTypedAnswer('<=', '<')).toBe(false);
    expect(checkTypedAnswer('ist gleich', '=')).toBe(true);
    expect(checkTypedAnswer('größer als', '>')).toBe(true);
    // Lösung als HTML-Verweis (Anki-Feld mit #html:true)
    expect(checkTypedAnswer('<', '&lt;')).toBe(true);
    // Zahlen bleiben Zahlen
    expect(checkTypedAnswer('1', '>')).toBe(false);
  });

  it('isComparisonOptions erkennt Vergleichsaufgaben (#1392)', () => {
    expect(isComparisonOptions(['<', '=', '>'])).toBe(true);
    expect(isComparisonOptions(['>', '<'])).toBe(true);
    expect(isComparisonOptions(['<', '=', '>', '1'])).toBe(false);
    expect(isComparisonOptions(['Paris', 'Berlin'])).toBe(false);
    expect(isComparisonOptions([])).toBe(false);
  });

  it('Vorlage: Lösung als Zeichen, genau zwei Falschantworten, auch in der Lernschicht', () => {
    const source = { prompt: 'Setze das passende Zeichen ein: {a}/{n} _ {b}/{n}', variables: 'a: 1..9; b: 1..9; n: 10', solution: 'vergleich(a/n; b/n)', format: 'zeichen' };
    expect(templateProblem(source, rng())).toBeNull();
    const template = compileTemplate(source);
    for (const task of instantiateMany(template, rng(), 10)) {
      expect(['<', '=', '>']).toContain(task.answer);
      expect(task.answer).toBe(task.value.n < 0 ? '<' : task.value.n > 0 ? '>' : '=');
    }
    expect(['<', '=', '>']).toContain(templateExample(source, rng())!.answer);

    // Lernschicht: drei Antworten, nicht mit Antworten anderer Fragen aufgefüllt.
    let col = emptyCollection();
    col = { ...col, notetypes: [...col.notetypes, ...BUB_LEARN_NOTETYPES] };
    const note = (fields: string[], at: number) => {
      col = addNote(col, { notetypeId: BUB_TASK_NOTETYPE.id, deckId: col.decks[0]!.id, fields: [...fields, ...Array<string>(15 - fields.length).fill('')] }, at).col;
    };
    note([source.prompt, source.variables, source.solution, source.format], 1_700_000_000_000);
    note(['{a} + {b}', 'a: 1..9; b: 1..9', 'a + b'], 1_700_000_000_001);
    const items = learnItemsOf(col);
    const [signId, plusId] = items.map((i) => i.id);
    const choices = deriveItems(items, 'choice', rng());
    const signs = choices.filter((c) => c.id.startsWith(signId!));
    expect(signs.length).toBeGreaterThan(0);
    for (const c of signs) {
      expect(c.wrong).toHaveLength(2);
      expect([c.correct, ...c.wrong].sort()).toEqual(['<', '=', '>']);
    }
    const plus = choices.filter((c) => c.id.startsWith(plusId!));
    expect(plus.length).toBeGreaterThan(0);
    expect(plus.every((c) => c.wrong.length === 3)).toBe(true);
  });

  it('auch mit Fehlerregeln keine Dubletten und nie die Lösung', () => {
    const template = compileTemplate({ prompt: '{a} _ {b}', variables: 'a: 1..20; b: 1..20', solution: 'vergleich(a; b)', format: 'zeichen', errors: 'vorzeichen = vergleich(b; a); rechenfehler = 0' });
    for (const task of instantiateMany(template, rng(), 10)) {
      const traps = trapAnswers(template, task).map((t) => t.text);
      expect(traps).not.toContain(task.answer);
      expect(new Set(traps).size).toBe(traps.length);
      for (const t of traps) expect(['<', '=', '>']).toContain(t);
    }
  });
});

describe('Formate allgemein (#1387)', () => {
  it('unbekanntes Format nennt alle Formate', () => {
    expect(() => compileTemplate({ prompt: '{a}', variables: 'a: 1', solution: 'a', format: 'euro' })).toThrow(/bruch, gemischt, dezimal, prozent, geld, gegliedert, zeichen/);
    expect(() => compileTemplate({ prompt: '{a:euro}', variables: 'a: 1', solution: 'a' })).toThrow(/geld, gegliedert, zeichen/);
  });

  it('jedes Format liefert Falschantworten ohne Lösung und ohne Dubletten', () => {
    // Formate der Fächer (`musik:…`, `chemie:…`, #2006) nehmen nur eigene Werte und haben eigene Tests.
    for (const format of (NUMBER_FORMATS as readonly NumberFormat[]).filter((f) => !f.includes(':'))) {
      for (const value of [rat(0), rat(7), rat(-3), rat(3, 4), rat(250000), rat(41, 10)]) {
        const correct = formatRational(value, format);
        const wrong = nearbyAnswers(value, format, rng(`${format}`), 3);
        if (format === 'zeichen') expect(wrong).toHaveLength(2);
        else if (format === 'geld' || format === 'gegliedert') expect(wrong, `${format} ${correct}`).toHaveLength(3);
        expect(new Set(wrong).size).toBe(wrong.length);
        expect(wrong).not.toContain(correct);
      }
    }
  });
});
