import { describe, expect, it } from 'vitest';
import { answerToolResult, carryColumns, decodePractice, DEFAULT_SUBTRACTION_METHOD, effectiveSubtractionMethod, encodePractice, generatePractice, normalizePractice, parseAnswerTool, PRACTICE_DEFAULT, practiceToolSpec, validateWrittenTask, writtenLayout, writtenTaskText, type PracticeSpec } from '../src';

/* Übungen zum schriftlichen Rechnen (#1777): Link-Text, Aufgabenerzeugung, Vorrang der Verfahren. */

const spec = (over: Partial<PracticeSpec>): PracticeSpec => ({ ...PRACTICE_DEFAULT, seed: 'abc123', ...over });

describe('Link-Text', () => {
  const cases: PracticeSpec[] = [
    spec({}),
    spec({ op: 'add', terms: 4, a: { min: 0, max: 99 }, b: { min: 10, max: 999999 }, carry: 'many', perChild: true }),
    spec({ op: 'sub', carry: 'one', method: 'ergaenzen-erweitern', mode: 'free', count: 30 }),
    spec({ op: 'mul', a: { min: 12, max: 345 }, b: { min: 2, max: 99 }, mode: 'watch', count: 1 }),
    spec({ op: 'div', a: { min: 100, max: 9999 }, b: { min: 10, max: 99 }, remainder: 'yes' }),
  ];
  it.each(cases)('Rundlauf: %o', (s) => {
    const code = encodePractice(s);
    expect(code).toMatch(/^[0-9a-z.-]+$/);
    expect(decodePractice(code)).toEqual(normalizePractice(s));
  });
  it('enthält keine Aufgaben und keine Lösungen', () => {
    expect(encodePractice(spec({})).length).toBeLessThan(60);
  });
  it.each([
    '',
    'x',
    '2.p.2.1-9.1-9.a.5.g.-.0.abc',
    '1.q.2.1-9.1-9.a.5.g.-.0.abc',
    '1.p.2.9-1.1-9.a.5.g.-.0.abc',
    '1.p.2.1-9999999.1-9.a.5.g.-.0.abc',
    '1.p.2.1-9.1-9.z.5.g.-.0.abc',
    '1.p.2.1-9.1-9.a.0.g.-.0.abc',
    '1.p.2.1-9.1-9.a.99.g.-.0.abc',
    '1.p.2.1-9.1-9.a.5.q.-.0.abc',
    '1.p.2.1-9.1-9.a.5.g.-.2.abc',
    '1.p.2.1-9.1-9.a.5.g.-.0.A B',
    '1.m.2.1-9.1-9.a.5.g.7.0.abc',
    '1.p.2.1-9.1-9.a.5.g.1.0.abc',
    '1.d.2.1-99.0-9.a.5.g.-.0.abc',
    '1.m.3.1-9.1-9.a.5.g.-.0.abc',
    '1.p.2.1-9.1-9.a.5.g.-.0',
    '1.p.2.1-9.1-9.a.5.g.-.0.abc.zu',
    `1.p.2.1-9.1-9.a.5.g.-.0.${'a'.repeat(200)}`,
  ])('weist kaputte Links ab: %s', (code) => {
    expect(decodePractice(code)).toBeNull();
  });
  it('nimmt nichts anderes als Text an', () => {
    expect(decodePractice(undefined as unknown as string)).toBeNull();
  });
});

describe('Aufgabenerzeugung', () => {
  it('ist deterministisch und hängt vom Seed ab', () => {
    const s = spec({ count: 12 });
    expect(generatePractice(s)).toEqual(generatePractice(s));
    expect(generatePractice(s).tasks).not.toEqual(generatePractice({ ...s, seed: 'anderer' }).tasks);
  });
  it('je Kind andere Zahlen nur mit perChild', () => {
    const same = spec({ count: 6, perChild: false });
    expect(generatePractice(same, 'kind1').tasks).toEqual(generatePractice(same, 'kind2').tasks);
    const own = { ...same, perChild: true };
    expect(generatePractice(own, 'kind1').tasks).not.toEqual(generatePractice(own, 'kind2').tasks);
    expect(generatePractice(own, 'kind1')).toEqual(generatePractice(own, 'kind1'));
  });
  it('liefert die gewünschte Anzahl gültiger, verschiedener Aufgaben im Bereich', () => {
    for (const op of ['add', 'sub', 'mul', 'div'] as const) {
      const s = spec({ op, count: 15, a: { min: 100, max: 999 }, b: op === 'div' ? { min: 2, max: 9 } : { min: 10, max: 99 }, terms: op === 'add' ? 3 : 2 });
      const { tasks, shortfall } = generatePractice(s);
      expect(shortfall).toBe(0);
      expect(tasks).toHaveLength(15);
      expect(new Set(tasks.map((t) => t.operands.join())).size).toBe(15);
      for (const t of tasks) {
        expect(validateWrittenTask(t)).toBeNull();
        expect(t.operands[0]).toBeGreaterThanOrEqual(op === 'sub' ? 10 : 100);
        if (op === 'add') expect(t.operands).toHaveLength(3);
      }
    }
  });
  it('hält Übertrag-Bedingungen ein (Addition)', () => {
    for (const [carry, ok] of [
      ['none', (n: number) => n === 0],
      ['one', (n: number) => n === 1],
      ['many', (n: number) => n >= 2],
    ] as const) {
      const { tasks, shortfall } = generatePractice(spec({ op: 'add', carry, count: 10, a: { min: 100, max: 999 }, b: { min: 100, max: 999 } }));
      expect(shortfall).toBe(0);
      for (const t of tasks) expect(ok(carryColumns(t))).toBe(true);
    }
  });
  it('hält Entbündeln-Bedingungen ein (Subtraktion, Minuend größer)', () => {
    const { tasks } = generatePractice(spec({ op: 'sub', carry: 'many', count: 10, a: { min: 100, max: 999 }, b: { min: 100, max: 999 } }));
    expect(tasks.length).toBe(10);
    for (const t of tasks) {
      expect(carryColumns(t)).toBeGreaterThanOrEqual(2);
      expect(t.operands[0]!).toBeGreaterThanOrEqual(t.operands[1]!);
    }
    const none = generatePractice(spec({ op: 'sub', carry: 'none', count: 10 })).tasks;
    for (const t of none) expect(carryColumns(t)).toBe(0);
  });
  it('Division: Rest ja/nein, Divisor im Bereich', () => {
    const base = { op: 'div', a: { min: 100, max: 999 }, b: { min: 10, max: 99 }, count: 12 } as const;
    for (const t of generatePractice(spec({ ...base, remainder: 'none' })).tasks) {
      expect(t.operands[0]! % t.operands[1]!).toBe(0);
      expect(t.operands[1]!).toBeGreaterThanOrEqual(10);
      expect(t.operands[0]!).toBeGreaterThanOrEqual(100);
      expect(t.operands[0]!).toBeLessThanOrEqual(999);
    }
    const withRest = generatePractice(spec({ ...base, remainder: 'yes' }));
    expect(withRest.tasks).toHaveLength(12);
    for (const t of withRest.tasks) expect(t.operands[0]! % t.operands[1]!).not.toBe(0);
  });
  it('meldet, wenn die Bedingungen zu eng sind', () => {
    const { tasks, shortfall } = generatePractice(spec({ op: 'add', carry: 'many', count: 5, a: { min: 1, max: 5 }, b: { min: 1, max: 5 } }));
    expect(tasks).toHaveLength(0);
    expect(shortfall).toBe(5);
    expect(generatePractice(spec({ op: 'add', count: 20, a: { min: 1, max: 3 }, b: { min: 1, max: 3 } })).shortfall).toBeGreaterThan(0);
  });
});

describe('Verfahren: Vorrang', () => {
  it('Link vor persönlich vor Standard', () => {
    expect(effectiveSubtractionMethod('ergaenzen-erweitern', 'abziehen-erweitern')).toBe('ergaenzen-erweitern');
    expect(effectiveSubtractionMethod(undefined, 'abziehen-erweitern')).toBe('abziehen-erweitern');
    expect(effectiveSubtractionMethod(null, null)).toBe(DEFAULT_SUBTRACTION_METHOD);
    // Vorgabe der Klasse (#1839): nach dem Link, vor der persönlichen Wahl
    expect(effectiveSubtractionMethod(undefined, 'abziehen-erweitern', 'ergaenzen-entbuendeln')).toBe('ergaenzen-entbuendeln');
    expect(effectiveSubtractionMethod('ergaenzen-erweitern', 'abziehen-erweitern', 'ergaenzen-entbuendeln')).toBe('ergaenzen-erweitern');
    expect(effectiveSubtractionMethod(undefined, undefined, 'ergaenzen-entbuendeln')).toBe('ergaenzen-entbuendeln');
    expect(effectiveSubtractionMethod(undefined, 'abziehen-erweitern', null)).toBe('abziehen-erweitern');
    expect(effectiveSubtractionMethod(undefined, 'abziehen-erweitern', 'unsinn' as never)).toBe('abziehen-erweitern');
    expect(effectiveSubtractionMethod('unsinn' as never, 'auch-nicht' as never)).toBe('abziehen-entbuendeln');
  });
});

describe('Dezimalzahlen in Übungen (#1780)', () => {
  const dec = (over: Partial<PracticeSpec>): PracticeSpec => spec({ decimals: 2, a: { min: 100, max: 9999 }, b: { min: 100, max: 999 }, count: 12, ...over });

  it('Link: zwölfter Teil nur bei Dezimalzahlen, alte Links bleiben gleich und gültig', () => {
    expect(encodePractice(spec({})).split('.')).toHaveLength(11);
    const code = encodePractice(dec({ op: 'add', mixedDecimals: true }));
    expect(code.split('.')[11]).toBe('2v');
    expect(decodePractice(code)).toEqual(normalizePractice(dec({ op: 'add', mixedDecimals: true })));
    expect(decodePractice(encodePractice(dec({ decimals: 3 })))).toMatchObject({ decimals: 3, mixedDecimals: false });
    expect(decodePractice('1.p.2.1-9.1-9.a.5.g.-.0.abc')).toMatchObject({ decimals: 0, mixedDecimals: false });
    for (const bad of ['1.p.2.1-9.1-9.a.5.g.-.0.abc.4e', '1.p.2.1-9.1-9.a.5.g.-.0.abc.0e', '1.p.2.1-9.1-9.a.5.g.-.0.abc.2x', '1.p.2.1-9.1-9.a.5.g.-.0.abc.2e.9']) expect(decodePractice(bad), bad).toBeNull();
  });

  it('normalisiert: Stellen 0 bis 3, „verschieden“ nur mit Stellen, Rest-Wunsch entfällt', () => {
    expect(normalizePractice(spec({ decimals: 9 })).decimals).toBe(3);
    expect(normalizePractice(spec({ decimals: -2 })).decimals).toBe(0);
    expect(normalizePractice(spec({ decimals: 0, mixedDecimals: true })).mixedDecimals).toBe(false);
    expect(normalizePractice(spec({ op: 'div', decimals: 1, remainder: 'yes' })).remainder).toBe('any');
    expect(normalizePractice({ ...spec({}), decimals: undefined } as unknown as PracticeSpec).decimals).toBe(0);
  });

  it('ganze Zahlen bleiben unverändert (kein Zufall mehr verbraucht, kein `decimals` an den Aufgaben)', () => {
    for (const t of generatePractice(spec({ count: 10 })).tasks) expect(t.decimals).toBeUndefined();
  });

  it('Addition und Subtraktion: gültige Aufgaben mit genau so vielen Stellen, bei „verschieden“ gemischt', () => {
    for (const op of ['add', 'sub'] as const) {
      const equal = generatePractice(dec({ op })).tasks;
      expect(equal).toHaveLength(12);
      for (const t of equal) {
        expect(validateWrittenTask(t)).toBeNull();
        expect(t.decimals).toEqual([2, 2]);
      }
      const mixed = generatePractice(dec({ op, mixedDecimals: true })).tasks;
      expect(mixed).toHaveLength(12);
      expect(new Set(mixed.map((t) => (t.decimals ?? []).join())).size).toBeGreaterThan(2);
      for (const t of mixed) expect(validateWrittenTask(t)).toBeNull();
    }
  });

  it('Subtraktion: Minuend ist nie kleiner als der Subtrahend (nach dem Angleichen der Stellen)', () => {
    for (const t of generatePractice(dec({ op: 'sub', mixedDecimals: true, count: 25 })).tasks) {
      const l = writtenLayout(t);
      expect(Number(l.result.replace(',', '.'))).toBeGreaterThanOrEqual(0);
    }
  });

  it('Übertrag-Bedingung gilt auch mit Komma (Spalten des gleichen Stellenwerts)', () => {
    const { tasks, shortfall } = generatePractice(dec({ op: 'add', carry: 'none', count: 10 }));
    expect(shortfall).toBe(0);
    for (const t of tasks) expect(carryColumns(t)).toBe(0);
    for (const t of generatePractice(dec({ op: 'sub', carry: 'many', count: 8, mixedDecimals: true })).tasks) expect(carryColumns(t)).toBeGreaterThanOrEqual(2);
  });

  it('Multiplikation: Faktoren mit Stellen, Summe höchstens sechs', () => {
    const { tasks } = generatePractice(dec({ op: 'mul', decimals: 3, b: { min: 10, max: 99 } }));
    expect(tasks.length).toBeGreaterThan(5);
    for (const t of tasks) {
      expect(validateWrittenTask(t)).toBeNull();
      expect(t.decimals).toEqual([3, 3]);
    }
  });

  it('Division geht immer auf; Teiler mit Komma nur bei „verschieden“', () => {
    const fixed = generatePractice(dec({ op: 'div', decimals: 2, b: { min: 2, max: 9 }, a: { min: 10, max: 999 } }));
    expect(fixed.tasks.length).toBeGreaterThan(5);
    for (const t of fixed.tasks) {
      expect(validateWrittenTask(t)).toBeNull();
      expect(t.decimals?.[1] ?? 0).toBe(0);
      expect(writtenLayout(t).result).not.toMatch(/ R /);
    }
    const mixed = generatePractice(dec({ op: 'div', decimals: 2, mixedDecimals: true, b: { min: 2, max: 9 }, a: { min: 10, max: 999 }, count: 25 }));
    expect(mixed.tasks.some((t) => (t.decimals?.[1] ?? 0) > 0)).toBe(true);
    for (const t of mixed.tasks) expect(validateWrittenTask(t)).toBeNull();
  });

  it('Aufruf des Werkzeugs: mit Komma, Division mit „geteilt-dezimal“ bei ganzen Zahlen; Ergebnis stimmt mit dem Raster', () => {
    const t = generatePractice(dec({ op: 'add', count: 3 })).tasks[0]!;
    const call = practiceToolSpec(t);
    expect(call).toMatch(/^schriftlich\(plus; \d+,\d\d; \d+,\d\d\)$/);
    expect(parseAnswerTool(call)).toEqual({ kind: 'schriftlich', task: t });
    expect(answerToolResult(parseAnswerTool(call)!)).toBe(writtenLayout(t).result);
    expect(practiceToolSpec({ op: 'div', operands: [7, 4], exact: true })).toBe('schriftlich(geteilt-dezimal; 7; 4)');
    expect(writtenTaskText(t)).toMatch(/^\d+,\d\d \+ \d+,\d\d$/);
  });
});
