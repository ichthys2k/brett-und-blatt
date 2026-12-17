import { describe, expect, it } from 'vitest';
import {
  approxRational,
  checkNumberAnswer,
  checkTypedAnswer,
  compileTemplate,
  equationsEqual,
  errorRuleLabel,
  evalExpr,
  evalSurd,
  formatSurd,
  instantiate,
  logRational,
  normalForm,
  parseExpr,
  parseSurdAnswer,
  rat,
  ratToNumber,
  surd,
  surdToTex,
  termsEqual,
  trapAnswers,
  nearbyAnswers,
} from '../src/math';
import { Rng } from '../src/random';

const ev = (s: string) => evalExpr(parseExpr(s), {});
const sd = (s: string) => formatSurd(evalSurd(parseExpr(s), {}));

describe('Wurzelzahlen', () => {
  it('normalisiert a·√b', () => {
    expect(formatSurd(surd(rat(1), 18))).toBe('3√2');
    expect(formatSurd(surd(rat(1), 12))).toBe('2√3');
    expect(formatSurd(surd(rat(2), 50))).toBe('10√2');
    expect(formatSurd(surd(rat(1, 2), 8))).toBe('√2');
    expect(formatSurd(surd(rat(-1), 2))).toBe('−√2');
    expect(formatSurd(surd(rat(1, 2), 2))).toBe('√2/2');
    expect(formatSurd(surd(rat(3), 49))).toBe('21');
    expect(formatSurd(surd(rat(1), 0))).toBe('0');
    expect(formatSurd(surd(rat(1), 30))).toBe('√30');
  });
  it('rechnet exakt', () => {
    expect(sd('sqrt(12)')).toBe('2√3');
    expect(sd('√8 * √2')).toBe('4');
    expect(sd('sqrt(2) + sqrt(8)')).toBe('3√2');
    expect(sd('sqrt(18) / sqrt(2)')).toBe('3');
    expect(sd('1 / sqrt(2)')).toBe('√2/2');
    expect(sd('(1 + 0) * sqrt(3) ^ 2')).toBe('3');
    expect(sd('sqrt(9/4)')).toBe('3/2');
    expect(sd('sqrt(1/2)')).toBe('√2/2');
    expect(() => sd('sqrt(2) + sqrt(3)')).toThrow();
    expect(() => sd('sqrt(-4)')).toThrow();
  });
  it('liest √ und Funktionen im Ausdruck', () => {
    expect(ev('√16')).toEqual(rat(4));
    expect(ev('√(9 + 16)')).toEqual(rat(5));
    expect(ev('sqrt(2.25)')).toEqual(rat(3, 2));
    expect(ev('wurzel(49)')).toEqual(rat(7));
  });
  it('nähert Nichtquadrate als Bruch', () => {
    expect(ratToNumber(ev('sqrt(2)'))).toBeCloseTo(1.414214, 6);
  });
  it('Potenzen mit Bruch-Hochzahl', () => {
    expect(ev('pot(8; 1/3)')).toEqual(rat(2));
    expect(ev('8^(1/3)')).toEqual(rat(2));
    expect(ev('pot(4; 3/2)')).toEqual(rat(8));
    expect(ev('pot(4; -1/2)')).toEqual(rat(1, 2));
    expect(ev('pot(1/4; 1/2)')).toEqual(rat(1, 2));
    expect(ev('2^(-3)')).toEqual(rat(1, 8));
    expect(sd('pot(2; 1/2)')).toBe('√2');
    expect(sd('pot(12; 1/2)')).toBe('2√3');
    expect(sd('pot(2; 3/2)')).toBe('2√2');
    expect(ratToNumber(ev('pot(2; 1/3)'))).toBeCloseTo(1.259921, 6);
    expect(() => ev('pot(-8; 1/3)')).toThrow();
  });
  it('Logarithmen', () => {
    expect(ev('log(2; 8)')).toEqual(rat(3));
    expect(ev('log(10; 1000)')).toEqual(rat(3));
    expect(ev('log(3; 1/9)')).toEqual(rat(-2));
    expect(ev('log(4; 8)')).toEqual(rat(3, 2));
    expect(ratToNumber(ev('log(2; 10)'))).toBeCloseTo(3.321928, 6);
    expect(() => ev('log(1; 5)')).toThrow();
    expect(logRational(rat(2), rat(1))).toEqual(rat(0));
  });
  it('Ausgabe als LaTeX', () => {
    expect(surdToTex(surd(rat(3), 2))).toBe('3\\sqrt{2}');
    expect(surdToTex(surd(rat(1, 2), 2))).toBe('\\frac{\\sqrt{2}}{2}');
    expect(surdToTex(surd(rat(-3, 2), 2))).toBe('-\\frac{3\\sqrt{2}}{2}');
  });
});

describe('Vorlagen mit Format „wurzel“', () => {
  const source = { prompt: 'Vereinfache \\(\\sqrt{ {n} }\\).', variables: 'n: 8|12|18|20|27|45|50', solution: 'sqrt(n)', format: 'wurzel', errors: 'wurzel-summe = sqrt(n-4) + sqrt(4)\nwurzel-nicht-vereinfacht = sqrt(n) + 1' };
  it('liefert exakte Antworten, Fehlerantworten und Ablenker', () => {
    const t = compileTemplate(source);
    const rng = Rng.fromSeed('wurzel', 'test');
    for (let i = 0; i < 20; i++) {
      const task = instantiate(t, rng)!;
      expect(task.surd).toBeDefined();
      expect(task.answer).toMatch(/√/);
      expect(checkTypedAnswer(task.answer, task.answer, true)).toBe(true);
      const near = nearbyAnswers(task.value, task.format, rng, 3, task.surd);
      expect(near.length).toBe(3);
      expect(near).not.toContain(task.answer);
      for (const w of near) expect(checkTypedAnswer(w, task.answer)).toBe(false);
      for (const trap of trapAnswers(t, task)) expect(trap.text).not.toBe(task.answer);
    }
  });
  it('Platzhalter in Wurzelform', () => {
    const t = compileTemplate({ prompt: 'Rechne {sqrt(n):wurzel}.', variables: 'n: 18', solution: 'n' });
    expect(instantiate(t, Rng.fromSeed('p', 'x'))!.prompt).toContain('3√2');
  });
});

describe('Terme', () => {
  it('Normalform', () => {
    expect(normalForm('(a+b)^2')).toBe('a^2 + 2ab + b^2');
    expect(normalForm('(x+3)(x-3)')).toBe('x^2 - 9');
    expect(normalForm('3(2x - 4) - 2(x - 1)')).toBe('4x - 10');
    expect(normalForm('0,5x + x/2')).toBe('x');
    expect(normalForm('x²·x³')).toBe('x^5');
    expect(normalForm('1/x')).toBeNull();
  });
  it('gleichwertig oder nicht', () => {
    expect(termsEqual('(a+b)^2', 'a^2+2ab+b^2')).toBe(true);
    expect(termsEqual('(a+b)^2', 'a^2+b^2')).toBe(false);
    expect(termsEqual('2x+3', '3+x·2')).toBe(true);
    expect(termsEqual('(x-1)(x+1)', 'x²-1')).toBe(true);
    expect(termsEqual('(3x)^2', '3x^2')).toBe(false);
    expect(termsEqual('x/2', '0,5x')).toBe(true);
    expect(termsEqual('2(a-b)', '2a-2b')).toBe(true);
    expect(termsEqual('2(a-b)', '2a-b')).toBe(false);
    expect(termsEqual('x+', 'x')).toBe(false);
  });
  it('Nicht-Polynome per Stichprobe', () => {
    expect(termsEqual('(x²-1)/(x-1)', 'x+1')).toBe(true);
    expect(termsEqual('1/x + 1/y', '(x+y)/(x*y)')).toBe(true);
    expect(termsEqual('1/x', '1/(x+1)')).toBe(false);
    expect(termsEqual('sqrt(x^2)', 'abs(x)')).toBe(true);
    expect(termsEqual('sqrt(x)', 'x')).toBe(false);
  });
  it('Gleichungen', () => {
    expect(equationsEqual('y=2x+3', 'y = 3 + 2x')).toBe(true);
    expect(equationsEqual('2y=4x+6', 'y=2x+3')).toBe(true);
    expect(equationsEqual('2y=4x+6', 'y=2x+3', true)).toBe(false);
    expect(equationsEqual('y=2x+4', 'y=2x+3')).toBe(false);
    expect(equationsEqual('y-2x-3=0', 'y=2x+3')).toBe(true);
  });
});

describe('checkTypedAnswer: neue Antwortformen', () => {
  it('Wurzeln', () => {
    for (const a of ['3√2', '3*sqrt(2)', '3·√2', '3 sqrt(2)', '√18', 'sqrt(18)', '3√(2)', '3*wurzel(2)']) expect(checkTypedAnswer(a, '3√2')).toBe(true);
    expect(checkTypedAnswer('4,243', '3√2')).toBe(true);
    expect(checkTypedAnswer('4,24', '3√2')).toBe(false);
    expect(checkTypedAnswer('4,244', '3√2')).toBe(false);
    expect(checkTypedAnswer('2√3', '3√2')).toBe(false);
    expect(checkTypedAnswer('3√2', '3√2', true)).toBe(true);
    expect(checkTypedAnswer('3*sqrt(2)', '3√2', true)).toBe(true);
    expect(checkTypedAnswer('√18', '3√2', true)).toBe(false);
    expect(checkTypedAnswer('4,243', '3√2', true)).toBe(false);
    expect(checkTypedAnswer('√2/2', '\\(\\frac{\\sqrt{2}}{2}\\)')).toBe(true);
    expect(checkTypedAnswer('1/√2', '√2/2')).toBe(true);
    expect(checkTypedAnswer('2^(1/2)', '√2')).toBe(true);
    expect(checkTypedAnswer('−√2', '-√2')).toBe(true);
    expect(checkTypedAnswer('√2', '-√2')).toBe(false);
    expect(parseSurdAnswer('x')).toBeNull();
  });
  it('Zahl in Wurzelschreibweise und Näherung', () => {
    expect(checkTypedAnswer('√9', '3')).toBe(true);
    expect(checkTypedAnswer('√9', '3', true)).toBe(false);
    expect(checkTypedAnswer('2^3', '8')).toBe(true);
    expect(checkTypedAnswer('√2', '≈ 1,414')).toBe(true);
    expect(checkTypedAnswer('1,414', '≈ 1,414')).toBe(true);
  });
  it('Punkte und Zahlenpaare', () => {
    expect(checkTypedAnswer('(2|3)', '(2|3)')).toBe(true);
    expect(checkTypedAnswer('(2; 3)', '(2|3)')).toBe(true);
    expect(checkTypedAnswer('P(2|3)', '(2; 3)')).toBe(true);
    expect(checkTypedAnswer('2; 3', '(2|3)')).toBe(true);
    expect(checkTypedAnswer('(3|2)', '(2|3)')).toBe(false);
    expect(checkTypedAnswer('(2|3|4)', '(2|3)')).toBe(false);
    expect(checkTypedAnswer('(0,5|−1)', '(1/2|-1)')).toBe(true);
    expect(checkTypedAnswer('(1|√2)', '(1|√2)')).toBe(true);
    expect(checkTypedAnswer('(2, 3)', '(2|3)')).toBe(true);
    expect(checkTypedAnswer('(2|4)', '(2|3)')).toBe(false);
  });
  it('Lösungsmengen', () => {
    expect(checkTypedAnswer('L={2; -3}', 'L={-3; 2}')).toBe(true);
    expect(checkTypedAnswer('{2; -3}', 'L = {-3; 2}')).toBe(true);
    expect(checkTypedAnswer('2; -3', 'L={-3; 2}')).toBe(true);
    expect(checkTypedAnswer('2, -3', 'L={-3; 2}')).toBe(true);
    expect(checkTypedAnswer('x=2; x=-3', 'L={-3; 2}')).toBe(true);
    expect(checkTypedAnswer('2', 'L={-3; 2}')).toBe(false);
    expect(checkTypedAnswer('2; 2', 'L={-3; 2}')).toBe(false);
    expect(checkTypedAnswer('2; -3; 5', 'L={-3; 2}')).toBe(false);
    expect(checkTypedAnswer('L={1/2}', 'L={0,5}')).toBe(true);
    expect(checkTypedAnswer('3', 'L={3}')).toBe(true);
    expect(checkTypedAnswer('L={√2; -√2}', 'L={-√2; √2}')).toBe(true);
    expect(checkTypedAnswer('∅', 'L={}')).toBe(true);
    expect(checkTypedAnswer('{}', 'L={}')).toBe(true);
    expect(checkTypedAnswer('L={}', 'L={1}')).toBe(false);
    expect(checkTypedAnswer('(1|2); (3|4)', 'L={(3|4); (1|2)}')).toBe(true);
  });
  it('Geradengleichungen und Terme', () => {
    expect(checkTypedAnswer('y=2x+3', 'y=2x+3')).toBe(true);
    expect(checkTypedAnswer('y = 3 + 2·x', 'y=2x+3')).toBe(true);
    expect(checkTypedAnswer('y=0,5x-1', 'y=x/2-1')).toBe(true);
    expect(checkTypedAnswer('y=2x+4', 'y=2x+3')).toBe(false);
    expect(checkTypedAnswer('2x+3', 'y=2x+3')).toBe(false);
    expect(checkTypedAnswer('2y=4x+6', 'y=2x+3')).toBe(true);
    expect(checkTypedAnswer('2y=4x+6', 'y=2x+3', true)).toBe(false);
    expect(checkTypedAnswer('y=3+2x', 'y=2x+3', true)).toBe(true);
    expect(checkTypedAnswer('x=3', 'x=3')).toBe(true);
    expect(checkTypedAnswer('x=4', 'x=3')).toBe(false);
    expect(checkTypedAnswer('a²+2ab+b²', '(a+b)^2')).toBe(true);
    expect(checkTypedAnswer('(a+b)(a+b)', 'a^2+2ab+b^2')).toBe(true);
    expect(checkTypedAnswer('(a+b)(a+b)', 'a^2+2ab+b^2', true)).toBe(false);
    expect(checkTypedAnswer('2ab+a²+b²', 'a^2+2ab+b^2', true)).toBe(true);
    expect(checkTypedAnswer('a²+b²', 'a^2+2ab+b^2')).toBe(false);
  });
  it('Bisheriges bleibt', () => {
    expect(checkTypedAnswer('0,75', '3/4')).toBe(true);
    expect(checkTypedAnswer('6/8', '3/4', true)).toBe(false);
    expect(checkTypedAnswer('X', 'x')).toBe(true);
    expect(checkTypedAnswer('Berlin', 'berlin')).toBe(true);
    expect(checkTypedAnswer('Paris', 'Berlin')).toBe(false);
    expect(checkTypedAnswer('', '3')).toBe(false);
    expect(checkTypedAnswer('<', '<')).toBe(true);
    expect(checkTypedAnswer('3', '3')).toBe(checkNumberAnswer('3', '3'));
  });
});

describe('Fehlerkennungen Klasse 8–10', () => {
  it('haben Anzeigenamen', () => {
    for (const id of ['wurzel-nicht-vereinfacht', 'wurzel-summe', 'binom-mittelglied', 'vorzeichen-klammer', 'quadrat-vergessen', 'pq-vorzeichen']) expect(errorRuleLabel(id)).not.toBe(id);
  });
  it('liefern Falschantworten aus Fehlerregeln', () => {
    const t = compileTemplate({ prompt: 'Berechne \\(\\sqrt{ {a} } + \\sqrt{ {b} }\\)', variables: 'a: 9; b: 16', solution: 'sqrt(a) + sqrt(b)', errors: 'wurzel-summe = sqrt(a+b)' });
    const task = instantiate(t, Rng.fromSeed('e', 'x'))!;
    expect(task.answer).toBe('7');
    expect(trapAnswers(t, task).map((x) => x.rule)).toEqual(['wurzel-summe']);
    expect(approxRational(1.5)).toEqual(rat(3, 2));
  });
});
