import { describe, expect, it } from 'vitest';
import {
  answerToolCode,
  answerToolError,
  answerToolResult,
  applyScaleOp,
  checkToolShape,
  checkTypedAnswer,
  compileTemplate,
  formatScale,
  instantiateMany,
  isSolvedScale,
  lineEquation,
  lineHint,
  linePoints,
  lineSubmitText,
  parseAnswerTool,
  Rng,
  scaleHint,
  scaleStart,
  solvedScaleValue,
  type LineAnswerTool,
  type ScaleAnswerTool,
  type ScaleOp,
  type TaskItem,
} from '../src';

/* Lücken der Antwort-Werkzeuge (#1811): Waage mit Klammern und Gerade mit gebrochener Steigung. */

const scale = (spec: string) => (parseAnswerTool(spec) as ScaleAnswerTool).task;
const line = (spec: string) => (parseAnswerTool(spec) as LineAnswerTool).task;

describe('Waage mit Klammern', () => {
  it('liest a(x + b) = c und a(x + b) = c(x + d)', () => {
    expect(scale('waage(klammer; 2; 3; 14)')).toEqual({ a: 2, b: 3, c: 14, d: 0, paren: 'links' });
    expect(scale('waage(klammer; 3; -2; 2; 1)')).toEqual({ a: 3, b: -2, c: 2, d: 1, paren: 'beide' });
    expect(checkToolShape('waage', ['klammer', 'a', 'b', 'c'])).toEqual({ name: 'waage', word: 'klammer', numbers: ['a', 'b', 'c'] });
    expect(answerToolCode('waage', 'klammer', [2, 3, 14])).toBe('waage(klammer; 2; 3; 14)');
    for (const bad of ['waage(klammer; 1; 3; 14)', 'waage(klammer; 13; 0; 5)', 'waage(klammer; 2; 30; 5)', 'waage(klammer; 2; 3)', 'waage(klammer; 2; 3; 4; 5; 6)', 'waage(klammer; 3; 1; 3; 2)', 'waage(klammer; 2; 3; 100)', 'waage(klammer; 2; 3; 1; 5)']) {
      expect(parseAnswerTool(bad), bad).toBeNull();
      expect(answerToolError(bad), bad).not.toBeNull();
    }
  });

  it('die Antwort ist die Lösung', () => {
    expect(answerToolResult(parseAnswerTool('waage(klammer; 2; 3; 14)')!)).toBe('4');
    expect(answerToolResult(parseAnswerTool('waage(klammer; 3; -2; 2; 1)')!)).toBe('8');
    expect(answerToolResult(parseAnswerTool('waage(klammer; -2; 1; 7)')!)).toBe('−9/2');
    expect(checkTypedAnswer(answerToolResult(parseAnswerTool('waage(klammer; -2; 1; 7)')!), '-4,5')).toBe(true);
    // Die alte Form bleibt unverändert.
    expect(scale('waage(2; 3; 1; 5)')).toEqual({ a: 2, b: 3, c: 1, d: 5 });
  });

  it('zeigt die Klammern; „Klammer ausmultiplizieren“ ist ein eigener Schritt', () => {
    let state = scaleStart(scale('waage(klammer; 3; -2; 2; 1)'));
    expect(formatScale(state)).toBe('3(x − 2) = 2(x + 1)');
    expect(scaleHint(state)).toMatch(/Klammer/);
    for (const kind of ['add', 'sub', 'mul', 'div', 'addx', 'subx', 'neg'] as const) {
      expect(() => applyScaleOp(state, { kind, n: 2 }), kind).toThrow(/Klammer/);
    }
    expect(formatScale(applyScaleOp(state, { kind: 'swap', n: 0 }))).toBe('2(x + 1) = 3(x − 2)');
    state = applyScaleOp(state, { kind: 'expand', n: 0 });
    expect(formatScale(state)).toBe('3x − 6 = 2x + 2');
    expect(() => applyScaleOp(state, { kind: 'expand', n: 0 })).toThrow(/keine Klammer/);
    const rest: ScaleOp[] = [{ kind: 'subx', n: 2 }, { kind: 'add', n: 6 }];
    for (const op of rest) state = applyScaleOp(state, op);
    expect(formatScale(state)).toBe('x = 8');
    expect(isSolvedScale(state)).toBe(true);
    expect(solvedScaleValue(state)).toEqual({ n: 8, d: 1 });
  });

  it('a(x + b) = c: Faktor und Brüche', () => {
    let state = scaleStart(scale('waage(klammer; -2; 1; 7)'));
    expect(formatScale(state)).toBe('−2(x + 1) = 7');
    state = applyScaleOp(state, { kind: 'expand', n: 0 });
    expect(formatScale(state)).toBe('−2x − 2 = 7');
    state = applyScaleOp(state, { kind: 'add', n: 2 });
    state = applyScaleOp(state, { kind: 'div', n: 2 });
    state = applyScaleOp(state, { kind: 'neg', n: 0 });
    expect(formatScale(state)).toBe('x = −9/2');
    expect(isSolvedScale(state)).toBe(true);
  });

  it('Vorlage: die Lösung stimmt, Klammern stehen in der Aufgabe', () => {
    const base: TaskItem = { kind: 'task', id: 't', prompt: '{a}(x + {b}) = {c}', variables: 'x: -5..9; a: 2..6; b: -6..6; c = a · (x + b)', solution: 'x', tool: 'waage(klammer; a; b; c)' };
    const tasks = instantiateMany(compileTemplate(base), Rng.fromSeed('k', '1'), 30);
    expect(tasks).toHaveLength(30);
    for (const t of tasks) {
      expect(t.tool).toMatch(/^waage\(klammer; /);
      expect(checkTypedAnswer(answerToolResult(parseAnswerTool(t.tool!)!), t.answer), t.tool).toBe(true);
    }
    const both: TaskItem = { ...base, variables: 'x: -5..9; a: 2..6; c: -5..-2; b: -6..6; d = (a · (x + b)) / c - x', solution: 'x', tool: 'waage(klammer; a; b; c; d)' };
    for (const t of instantiateMany(compileTemplate(both), Rng.fromSeed('k', '2'), 20)) expect(checkTypedAnswer(answerToolResult(parseAnswerTool(t.tool!)!), t.answer), t.tool).toBe(true);
  });
});

describe('Gerade mit gebrochener Steigung', () => {
  it('liest gerade(z/n; b), kürzt und braucht zwei Gitterpunkte', () => {
    expect(line('gerade(1/2; 1)')).toEqual({ m: 1, n: 2, b: 1 });
    expect(line('gerade(-3/2; 0)')).toEqual({ m: -3, n: 2, b: 0 });
    expect(line('gerade(2/4; 1)')).toEqual({ m: 1, n: 2, b: 1 });
    expect(line('gerade(6/3; 1)')).toEqual({ m: 2, b: 1 });
    // y ist nur an jedem zweiten x ganz: x = −4, −2, 0, 2, 4 (y = −1 … 3).
    expect(linePoints(line('gerade(1/2; 1)'))).toEqual([-4, -2, 0, 2, 4].map((x) => ({ x, y: x / 2 + 1 })));
    // Im Fenster liegen höchstens zwei Punkte, das genügt (x = −3 und 0, 3 passt zu y = 0 + …).
    expect(linePoints(line('gerade(1/3; 4)')).length).toBeGreaterThanOrEqual(2);
    for (const bad of ['gerade(1/0; 1)', 'gerade(1/2; 7)', 'gerade(1/2)', 'gerade(1/10; 0)', 'gerade(1/2/3; 1)', 'gerade(1/2; 1/2)', 'gerade(x/2; 1)']) {
      expect(parseAnswerTool(bad), bad).toBeNull();
    }
    expect(answerToolError('gerade(1/2; 1)')).toBeNull();
  });

  it('die Antwort ist die Steigung als Bruch; 1/2 und 0,5 gelten', () => {
    const tool = parseAnswerTool('gerade(1/2; 1)')!;
    expect(answerToolResult(tool)).toBe('1/2');
    for (const typed of ['1/2', '0,5', '0.5', '2/4']) expect(checkTypedAnswer(answerToolResult(tool), typed), typed).toBe(true);
    expect(checkTypedAnswer(answerToolResult(tool), '2')).toBe(false);
    const neg = parseAnswerTool('gerade(-2/3; 1)')!;
    expect(answerToolResult(neg)).toBe('−2/3');
    expect(checkTypedAnswer(answerToolResult(neg), '-2/3')).toBe(true);
    expect(checkTypedAnswer(answerToolResult(neg), '2/3')).toBe(false);
  });

  it('gibt 1/2 ab, wenn beide Punkte stimmen, sonst die gezeichnete Gleichung', () => {
    const t = line('gerade(1/2; 1)');
    expect(lineEquation(t)).toBe('y = (1/2)x + 1');
    expect(lineSubmitText(t, { x: 0, y: 1 }, { x: 4, y: 3 })).toBe('1/2');
    expect(lineSubmitText(t, { x: -4, y: -1 }, { x: 2, y: 2 })).toBe('1/2');
    const parallel = lineSubmitText(t, { x: 0, y: 2 }, { x: 2, y: 3 })!;
    expect(parallel).toBe('y = (1/2)x + 2');
    expect(checkTypedAnswer(parallel, '1/2')).toBe(false);
    expect(lineSubmitText(t, { x: 0, y: 1 }, { x: 1, y: 1 })).toBe('y = 1');
    expect(lineHint(t, [{ x: 1, y: 1 }])).toMatch(/liegt nicht auf der Geraden/);
  });

  it('Vorlage: Bruch aus Zähler und Nenner, die Gerade geht durch zwei Gitterpunkte', () => {
    const item: TaskItem = { kind: 'task', id: 't', prompt: 'y = {z}/{n}x + {b}', variables: 'z: -3..3; n: 2..3; b: -3..3', solution: 'z/n', tool: 'gerade(z/n; b)', conditions: 'z != 0; ggT(abs(z); n) = 1' };
    const tasks = instantiateMany(compileTemplate(item), Rng.fromSeed('g', '1'), 30);
    expect(tasks.length).toBe(30);
    for (const t of tasks) {
      expect(t.tool).toMatch(/^gerade\(-?\d+\/\d+; -?\d+\)$/);
      expect(checkTypedAnswer(answerToolResult(parseAnswerTool(t.tool!)!), t.answer), t.tool).toBe(true);
    }
  });
});
