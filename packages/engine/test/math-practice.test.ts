import { describe, expect, it } from 'vitest';
import { carryColumns, decodePractice, DEFAULT_SUBTRACTION_METHOD, effectiveSubtractionMethod, encodePractice, generatePractice, normalizePractice, PRACTICE_DEFAULT, validateWrittenTask, type PracticeSpec } from '../src';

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
    expect(effectiveSubtractionMethod('unsinn' as never, 'auch-nicht' as never)).toBe('abziehen-entbuendeln');
  });
});
