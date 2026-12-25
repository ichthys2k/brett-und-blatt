import { describe, expect, it } from 'vitest';
import { canonicalJson, sameValue } from '../src/canonical';
import { addNote, BUB_LEARN_NOTETYPES, BUB_QUIZ_NOTETYPE, emptyCollection } from '../src';
import { decodeLearnOption, encodeLearnOption, learnItemsOf } from '../src/anki/learnItems';
import { mathToPlain, replaceMath, splitMath, texToPlain } from '../src/anki/math';
import { checkTypedAnswer } from '../src/math/answer';
import { evaluate, parseCondition } from '../src/math/expr';
import { FIGURE_HELP, figureAlt, figureFileName, figureFromFileName, figureMediaSvg, figureSvg, parseFigure, soundOf } from '../src/math/figures';
import { MathError } from '../src/math/rational';
import { surd } from '../src/math/surd';
import { compileTemplate, instantiate, templateBudget, templateProblem, TEMPLATE_CHECK_MIN_TRIES } from '../src/math/template';
import { equationsEqual, normalForm, parseTerm, termsEqual } from '../src/math/term';
import { Rng } from '../src/random';

/** Laufzeit eines Aufrufs in Millisekunden (großzügige Grenzen: Die Rechner der CI sind langsam und geteilt). */
const timed = (run: () => unknown): number => {
  const start = performance.now();
  run();
  return performance.now() - start;
};

describe('Terme vergleichen: Rechenbudget', () => {
  it('Schulaufgaben werden bewertet wie bisher', () => {
    const equal: [string, string][] = [
      ['(a+b)^2', 'a²+2ab+b²'],
      ['(a+b)(a-b)', 'a²-b²'],
      ['(x+1)(x+2)(x+3)', 'x³+6x²+11x+6'],
      ['(a+b+c)^2', 'a²+b²+c²+2ab+2ac+2bc'],
      ['(a+b)^12', '(a+b)^6·(a+b)^6'],
      ['(x+1)^10', '(x+1)^5(x+1)^5'],
      ['(2x-3y)^4', '16x^4-96x³y+216x²y²-216xy³+81y^4'],
      ['(a+b+c+d)^4', '((a+b+c+d)^2)^2'],
      ['(x²)^6', 'x^12'],
      ['x/2 + x/2', 'x'],
      ['√(x²)', 'abs(x)'],
      ['1/x + 1/x', '2/x'],
    ];
    for (const [a, b] of equal) expect(termsEqual(a, b), `${a} = ${b}`).toBe(true);
    const different: [string, string][] = [
      ['(a+b)^2', 'a²+b²'],
      ['(a+b)^12', '(a+b)^11'],
      ['(x+1)(x+2)(x+3)', 'x³+6x²+11x+5'],
      ['1/x', '2/x'],
    ];
    for (const [a, b] of different) expect(termsEqual(a, b), `${a} ≠ ${b}`).toBe(false);
    expect(normalForm('(a+b)^2')).toBe('a^2 + 2ab + b^2');
    expect(equationsEqual('2y=4x+6', 'y=2x+3')).toBe(true);
    expect(checkTypedAnswer('(a+b)^2', 'a²+2ab+b²')).toBe(true);
    expect(checkTypedAnswer('a^2+2ba+b^2', 'a²+2ab+b²')).toBe(true);
    expect(checkTypedAnswer('a²+ab+b²', 'a²+2ab+b²')).toBe(false);
  });

  it('übergroße Terme gelten schnell als nicht gleichwertig, ohne zu werfen', () => {
    const huge = ['((a+b+c+d)^9)^9', '(a+b+c+d+e+f+g+h)^12', '(a+b+c+d+e+f+g+h+i+j+k+l+m)^9', '((a+b+c+d+e+f)^6)^6', '((a+b+c+d+e+f+g+h+i+j)^4)^4', '((a+b)^12)^12', '(((x+y)^12)^12)^12', '(a+b)^12(c+d)^12(e+f)^12'];
    for (const input of huge) {
      let result: boolean | undefined;
      const ms = timed(() => (result = checkTypedAnswer(input, 'a²+2ab+b²')));
      expect(result, input).toBe(false);
      expect(ms, input).toBeLessThan(500);
      expect(termsEqual(input, input), input).toBe(false);
      expect(equationsEqual(`y=${input}`, 'y=a²+2ab+b²'), input).toBe(false);
    }
    expect(normalForm('((a+b)^12)^12')).toBeNull();
  });

  it('zu lange oder zu tief verschachtelte Terme sind nicht lesbar', () => {
    for (const source of ['('.repeat(5000) + 'x' + ')'.repeat(5000), '-'.repeat(5000) + 'x', 'x' + '^2'.repeat(900), '√'.repeat(3000) + 'x', 'x+'.repeat(3000) + 'x']) {
      expect(() => parseTerm(source)).toThrow(MathError);
      expect(termsEqual(source, 'x')).toBe(false);
      expect(checkTypedAnswer(source, 'x+1')).toBe(false);
    }
    expect(termsEqual('((((x))))', 'x')).toBe(true);
    expect(termsEqual('--x', 'x')).toBe(true);
  });
});

describe('Getippte Antworten werfen nie', () => {
  it('Sondereingaben sind falsch', () => {
    const inputs = ['((a+b)^12)^12', '__proto__', 'toString', 'constructor', '9^9^9^9', '\u0000', '🙂', 'figur:kadenz(60)', '{'.repeat(40), '\\('.repeat(20), 'L={' + '1;'.repeat(18) + '}', '1/0', '√-1', '(|)', '=', ';;;;', '10^400'];
    const answers = ['a²+2ab+b²', '42', 'L={1; 2}', '(2|3)', 'y=2x+3', '3√2', '12 m/s', 'Bär', '75 %', 'H₂O', '753 v. Chr.', '\\(\\frac{1}{2}\\)', '105 R 4'];
    for (const input of inputs) for (const answer of answers) for (const strict of [false, true]) expect(checkTypedAnswer(input, answer, strict), `${JSON.stringify(input)} für ${answer}`).toBe(false);
  });

  it('zerlegte Umlaute zählen wie zusammengesetzte', () => {
    expect(checkTypedAnswer('Ba\u0308r', 'Bär')).toBe(true);
    expect(checkTypedAnswer('Bär', 'Ba\u0308r')).toBe(true);
    expect(checkTypedAnswer('Ba\u0308r', 'Bär', false, undefined, 'genau')).toBe(true);
    expect(checkTypedAnswer('e\u0301cole', 'école', false, undefined, 'akzente')).toBe(true);
    expect(checkTypedAnswer('ecole', 'école', false, undefined, 'akzente')).toBe(false);
    expect(checkTypedAnswer('Bar', 'Bär', false, undefined, 'genau')).toBe(false);
  });
});

describe('Lösungsmengen zuordnen', () => {
  const set = (items: (string | number)[]) => `L={${items.join('; ')}}`;

  it('ordnet wie bisher zu, unabhängig von der Reihenfolge', () => {
    expect(checkTypedAnswer('3; 2; 1', set([1, 2, 3]))).toBe(true);
    expect(checkTypedAnswer('L={-3; 2}', set([2, -3]))).toBe(true);
    expect(checkTypedAnswer('1; 2', set([1, 2, 3]))).toBe(false);
    expect(checkTypedAnswer('1; 1; 2', set([1, 2, 3]))).toBe(false);
    expect(checkTypedAnswer('0,5; 2', set(['1/2', 2]))).toBe(true);
    expect(checkTypedAnswer('{}', 'L={}')).toBe(true);
    // Ein Element passt zu zwei Sollwerten, das andere nur zu einem: Die Zuordnung findet die passende Verteilung.
    expect(checkTypedAnswer('x+1; 2', set(['1+x', 2]))).toBe(true);
    const divisors = [1, 2, 3, 4, 5, 6, 8, 9, 10, 12, 15, 18, 20, 24, 30, 36, 40, 45, 60, 72, 90, 120, 180, 360];
    expect(checkTypedAnswer([...divisors].reverse().join('; '), `T={${divisors.join('; ')}}`)).toBe(true);
    expect(checkTypedAnswer(divisors.slice(1).concat(7).join('; '), `T={${divisors.join('; ')}}`)).toBe(false);
  });

  it('viele gleiche Elemente kosten keine Rechenzeit', () => {
    for (const n of [9, 12, 16, 24]) {
      const want = set([...Array<string>(n - 1).fill('1'), '2']);
      const input = Array<string>(n).fill('1').join(';');
      let result: boolean | undefined;
      expect(timed(() => (result = checkTypedAnswer(input, want)))).toBeLessThan(500);
      expect(result).toBe(false);
      expect(checkTypedAnswer(`2;${Array<string>(n - 1).fill('1').join(';')}`, want)).toBe(true);
    }
  });
});

describe('Bilder aus Text: ungültige Werte sind kein Bild', () => {
  const edge = ['figur:kadenz(60)', 'figur:akkord(60; 7)', 'figur:tonleiter(60; 2)', 'figur:intervall(-1; 60)', 'figur:stumm(7; 60)', 'figur:constructor()', 'figur:toString()'];

  it('Werte am Rand des Tonraums werfen nicht', () => {
    for (const code of edge) {
      expect(parseFigure(code), code).toBeNull();
      expect(figureAlt(code), code).toBe('');
      expect(figureSvg(code), code).toBeNull();
      expect(soundOf(code), code).toBeNull();
      expect(figureFileName(code), code).toBeNull();
    }
    expect(figureFromFileName('figur-kadenz-60.svg')).toBeNull();
    expect(figureMediaSvg('figur-kadenz-60.svg')).toBeNull();
    expect(figureAlt('figur:kadenz(0)')).not.toBe('');
  });

  it('keine Figur wirft bei beliebigen Zahlen, und was sich lesen lässt, lässt sich zeichnen', () => {
    const values = [-61, -60, -8, -1, 0, 0.1, 1, 1.9, 2, 3, 5, 7, 12, 24, 59, 59.9, 60, 60.2, 61, 100, 1e6];
    for (const { name } of FIGURE_HELP) {
      for (let count = 0; count <= 4; count++) {
        const total = Math.min(values.length ** count, 150);
        for (let k = 0; k < total; k++) {
          const args = Array.from({ length: count }, (_, i) => values[(k * 7919 + i * 31 + Math.floor(k / (i + 1))) % values.length]);
          const code = `figur:${name}(${args.join('; ')})`;
          const fig = parseFigure(code);
          const alt = figureAlt(code);
          soundOf(code);
          const file = figureFileName(code);
          if (file) figureFromFileName(file);
          if (fig) {
            expect(alt, code).not.toBe('');
            expect(file, code).not.toBeNull();
          }
          // Zeichnen ist teurer: nur eine Stichprobe.
          if (k % 5 === 0) figureSvg(code);
        }
      }
    }
  });

  it('Lernstoff mit einem solchen Bild lädt, das Bild bleibt gewöhnlicher Text', () => {
    for (const image of ['<img src="figur-kadenz-60.svg">', 'figur:kadenz(60)']) {
      let col = emptyCollection();
      col = { ...col, notetypes: [...col.notetypes, ...BUB_LEARN_NOTETYPES] };
      col = addNote(col, { notetypeId: BUB_QUIZ_NOTETYPE.id, deckId: col.decks[0]!.id, fields: ['Was hörst du?', 'A', 'B', 'C', 'D', '', '', image, '', '', ''], tags: [] }, 1_700_000_000_000).col;
      const items = learnItemsOf(col);
      expect(items).toHaveLength(1);
      expect((items[0] as { image?: string }).image).toBe(image.startsWith('<') ? 'figur-kadenz-60.svg' : image);
    }
  });

  it('Musikfunktionen in Vorlagen melden Werte außerhalb des Tonraums als Rechenfehler', () => {
    for (const source of ['tonplus(1; 60)', 'tonminus(-60; 60)', 'tonplus(60; 60)', 'intervallvon(-60; 60)']) {
      try {
        evaluate(source);
      } catch (e) {
        expect(e, source).toBeInstanceOf(MathError);
      }
    }
    const template = compileTemplate({ prompt: 'Welcher Ton liegt über {t}?', variables: 't: 55..60\nu = tonplus(t; 7)', solution: 'u' });
    const rng = Rng.fromSeed('ton', 'probe');
    for (let i = 0; i < 50; i++) expect(() => instantiate(template, rng, 20)).not.toThrow();
  });
});

describe('Mitgeschickte Vorlagen prüfen: Rechenbudget', () => {
  const task = (i: number, variables: string, conditions: string) => ({ id: `t${i}`, kind: 'task', prompt: 'Was ist {a}?', variables, solution: 'a', conditions });
  const option = (count: number, variables: (i: number) => string, conditions = 'a>9') => encodeLearnOption({ name: 'Probe', kind: 'task', items: Array.from({ length: count }, (_, i) => task(i, variables(i), conditions)) } as never);

  it('brauchbare Vorlagen bleiben brauchbar, auch viele auf einmal', () => {
    const text = option(150, (i) => `a: 1..9;b=a+${i}`, 'a>2');
    const decoded = decodeLearnOption(text);
    expect(decoded?.items).toHaveLength(150);
  });

  it('Vorlagen ohne Lösung und mit großen Wurzeln sind schnell abgelehnt', () => {
    const cases = [option(1, () => 'a: 1..9;b=sqrt(999999999989)'), option(120, (i) => `a: 1..2000;b=sqrt(${999999999989 - i * 3000}-a)`, 'a>2000'), option(20, (i) => `a: 1..2000;${Array.from({ length: 20 }, (_, k) => `b${k}=sqrt(${999999999989 - i * 1000 - k * 7}-a)`).join(';')}`, 'a>2000')];
    for (const text of cases) {
      let decoded: unknown;
      expect(timed(() => (decoded = decodeLearnOption(text)))).toBeLessThan(2000);
      expect(decoded).toBeNull();
    }
  });

  it('das gemeinsame Budget begrenzt die Versuche über alle Vorlagen, lässt aber jeder einen Rest', () => {
    const budget = templateBudget();
    const hopeless = { prompt: 'Was ist {a}?', variables: 'a: 1..9', solution: 'a', conditions: 'a>9' };
    const start = budget.work;
    expect(templateProblem(hopeless, Rng.fromSeed('a', 'x'), budget)).not.toBeNull();
    expect(budget.work).toBeLessThan(start);
    for (let i = 0; i < 400; i++) templateProblem(hopeless, Rng.fromSeed(`b${i}`, 'x'), budget);
    expect(budget.work).toBe(0);
    // Auch bei leerem Budget findet eine brauchbare Vorlage ihre Belegung in den Mindestversuchen.
    expect(TEMPLATE_CHECK_MIN_TRIES).toBeGreaterThanOrEqual(10);
    expect(templateProblem({ prompt: 'Was ist {a}?', variables: 'a: 1..9', solution: 'a' }, Rng.fromSeed('c', 'x'), budget)).toBeNull();
    // Ohne Budget (mitgelieferter Stoff) gilt die bisherige Zahl der Versuche.
    expect(templateProblem({ prompt: 'Was ist {a}?', variables: 'a: 1..400', solution: 'a', conditions: 'a = 77' }, Rng.fromSeed('d', 'x'))).toBeNull();
  });

  it('Wurzeln werden wie bisher zerlegt', () => {
    const cases: [number, number, number][] = [
      [18, 3, 2],
      [1, 1, 1],
      [2, 1, 2],
      [49, 7, 1],
      [50, 5, 2],
      [999983 * 999983, 999983, 1],
      [999999999989, 1, 999999999989],
      [4 * 99999999977, 2, 99999999977],
      [1e12, 1e6, 1],
      [999983 * 999979, 1, 999983 * 999979],
      [2 ** 39, 2 ** 19, 2],
      [3 * 7 * 7 * 10007 * 10007, 7 * 10007, 3],
    ];
    for (const [n, s, rest] of cases) expect(surd({ n: 1, d: 1 }, n), String(n)).toEqual({ a: { n: s, d: 1 }, b: rest });
    // Vergleich mit der einfachen Probedivision für kleine Zahlen.
    for (let n = 1; n <= 3000; n++) {
      let s = 1;
      let left = n;
      for (let p = 2; p * p <= left; p++) while (left % (p * p) === 0) [s, left] = [s * p, left / (p * p)];
      expect(surd({ n: 1, d: 1 }, n)).toEqual({ a: { n: s, d: 1 }, b: left });
    }
  });
});

describe('Grenzen der Leser', () => {
  it('Bedingungen: zu lange sind ein Rechenfehler, kein Stapelüberlauf', () => {
    expect(() => parseCondition(`${'1+'.repeat(50_000)}1 = 1`)).toThrow(MathError);
    expect(() => parseCondition(`${'('.repeat(3000)}1${')'.repeat(3000)} = 1`)).toThrow(MathError);
    expect(parseCondition('a + b < 10').op).toBe('<');
  });

  it('Formeln als Text: tief verschachtelte und sehr lange bleiben stehen, ohne zu werfen', () => {
    for (const tex of ['^{'.repeat(3000), '\\frac{'.repeat(5000), '\\sqrt{'.repeat(2000) + 'x' + '}'.repeat(2000), '_{'.repeat(500) + 'x']) {
      expect(() => texToPlain(tex)).not.toThrow();
      expect(() => mathToPlain(`\\(${tex}\\)`)).not.toThrow();
    }
    expect(texToPlain('\\frac{3}{4}')).toBe('3/4');
    expect(texToPlain('x^{2^{3}}')).toBe('x^(2³)');
    expect(texToPlain('2\\frac{1}{3}')).toBe('2 1/3');
    expect(texToPlain('\\constructor \\toString \\mathbb{constructor}')).toBe('constructor toString constructor');
  });

  it('Formeln ersetzen: wie bisher, auch bei vielen Anfängen ohne Ende in kurzer Zeit', () => {
    const render = (tex: string, display: boolean) => (tex === 'nicht' ? null : `<${display ? 'D' : 'I'}:${tex}>`);
    expect(replaceMath('a \\(x^2\\) b \\[y\\] c', render)).toBe('a <I:x^2> b <D:y> c');
    expect(replaceMath('<b title="\\(x\\)">\\( x &lt; 1 \\)</b>', render)).toBe('<b title="\\(x\\)"><I:x < 1></b>');
    expect(replaceMath('\\(nicht\\) und \\( \\) und \\(&nbsp;\\) und \\(a\\)', render)).toBe('\\(nicht\\) und \\( \\) und \\(&nbsp;\\) und <I:a>');
    expect(replaceMath('\\(offen und \\[zu\\]', render)).toBe('\\(offen und <D:zu>');
    expect(replaceMath('\\[offen \\(a\\) \\(b\\)', render)).toBe('\\[offen <I:a> <I:b>');
    expect(splitMath('a \\(x\\) b')).toEqual([{ text: 'a ' }, { tex: 'x', display: false }, { text: ' b' }]);
    const many = '\\('.repeat(200_000) + '\\[a\\]';
    let out = '';
    expect(timed(() => (out = replaceMath(many, render)))).toBeLessThan(1000);
    expect(out.endsWith('<D:a>')).toBe(true);
  });
});

describe('Namen aus dem Objekt-Prototyp', () => {
  it('sind in Ausdrücken unbekannte Variablen', () => {
    for (const name of ['toString', '__proto__', 'constructor', 'hasOwnProperty', 'valueOf']) expect(() => evaluate(name), name).toThrow(MathError);
    expect(() => evaluate('a + 1', {})).toThrow(MathError);
    expect(evaluate('a + 1', { a: { n: 2, d: 1 } })).toEqual({ n: 3, d: 1 });
    expect(() => compileTemplate({ prompt: '{a}', variables: '__proto__: 1..3\na: 1..2', solution: 'a' })).toThrow(MathError);
  });

  it('ein eigener Schlüssel „__proto__“ geht in den Vergleich ein', () => {
    const plain = JSON.parse('{"type":"place","cell":4}') as unknown;
    const extra = JSON.parse('{"type":"place","cell":4,"__proto__":{"x":1}}') as unknown;
    expect(sameValue(plain, extra)).toBe(false);
    expect(canonicalJson(extra)).toContain('__proto__');
    expect(sameValue({ b: 1, a: [{ d: 1, c: 2 }] }, { a: [{ c: 2, d: 1 }], b: 1 })).toBe(true);
    expect(canonicalJson({ b: 1, a: undefined, c: null })).toBe('{"b":1,"c":null}');
  });
});
