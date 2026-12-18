import { describe, expect, it } from 'vitest';
import {
  answerToolCode,
  answerToolError,
  answerToolResult,
  applyScaleOp,
  checkCrossCell,
  checkCrossSum,
  checkToolShape,
  checkTypedAnswer,
  compileTemplate,
  crossCellSum,
  formatScale,
  instantiateMany,
  isSolvedScale,
  lineEquation,
  lineHint,
  linePoints,
  lineSubmitText,
  lineThrough,
  movePoint,
  parseAnswerTool,
  placeParts,
  pointHint,
  Rng,
  scaleHint,
  scaleOpLabel,
  scaleStart,
  solvedScaleValue,
  templateProblem,
  type CrossAnswerTool,
  type LineAnswerTool,
  type ScaleAnswerTool,
  type ScaleOp,
  type TaskItem,
} from '../src';
import { equationsEqual } from '../src/math/term';

/* Malkreuz, Waage, Gerade (#1779): Lesen, Prüfen, Umformschritte, Ergebnis und Vorlagen mit diesen Werkzeugen. */

const cross = (spec: string) => (parseAnswerTool(spec) as CrossAnswerTool).task;
const scale = (spec: string) => (parseAnswerTool(spec) as ScaleAnswerTool).task;
const line = (spec: string) => (parseAnswerTool(spec) as LineAnswerTool).task;

describe('Malkreuz', () => {
  it('zerlegt die Faktoren in Stellenwerte, Nullstellen fallen weg', () => {
    expect(placeParts(23)).toEqual([20, 3]);
    expect(placeParts(305)).toEqual([300, 5]);
    expect(placeParts(7)).toEqual([7]);
    expect(cross('malkreuz(23; 14)')).toEqual({ a: 23, b: 14, cols: [20, 3], rows: [10, 4] });
    expect(cross('Malkreuz(205; 7)')).toMatchObject({ cols: [200, 5], rows: [7] });
  });

  it('lehnt Ungültiges ab', () => {
    for (const bad of ['malkreuz(23)', 'malkreuz(23; 14; 2)', 'malkreuz(1; 14)', 'malkreuz(1000; 2)', 'malkreuz(5; 7)', 'malkreuz(20; 3)', 'malkreuz(-23; 14)', 'malkreuz(2,5; 3)', 'malkreuz(a; 3)']) {
      expect(parseAnswerTool(bad), bad).toBeNull();
      expect(answerToolError(bad), bad).not.toBeNull();
    }
    expect(answerToolError('malkreuz(23; 14)')).toBeNull();
    expect(answerToolError('malkreuz(8; 45)')).toBeNull();
  });

  it('die Antwort ist das Produkt, die Felder zählen zusammen dazu', () => {
    const tool = parseAnswerTool('malkreuz(23; 14)')!;
    expect(answerToolResult(tool)).toBe('322');
    expect(crossCellSum(cross('malkreuz(23; 14)'))).toBe(322);
  });

  it('prüft ein Feld und erklärt den wahrscheinlichen Denkfehler', () => {
    const task = cross('malkreuz(23; 14)'); // Zeilen 10 und 4, Spalten 20 und 3
    expect(checkCrossCell(task, 0, 0, '200')).toEqual({ ok: true });
    expect(checkCrossCell(task, 0, 0, ' 200 ')).toEqual({ ok: true });
    const noZeros = checkCrossCell(task, 0, 0, '2');
    expect(noZeros.ok).toBe(false);
    expect(noZeros.ok ? '' : noZeros.hint).toMatch(/1 · 2 stimmt.*2 Nullen/);
    const oneZero = checkCrossCell(task, 0, 0, '20');
    expect(oneZero.ok ? '' : oneZero.hint).toMatch(/Ziffern passen, die Nullen nicht.*zusammen 2 Nullen/);
    expect((checkCrossCell(task, 0, 0, '30') as { hint: string }).hint).toMatch(/10 \+ 20 gerechnet/);
    expect((checkCrossCell(task, 1, 1, '13') as { hint: string }).hint).toMatch(/Rechne 4 · 3 noch einmal\./);
    expect((checkCrossCell(task, 0, 1, 'abc') as { hint: string }).hint).toMatch(/ganze Zahl/);
    // Ein Hinweis verrät die Lösung nicht.
    expect((checkCrossCell(task, 0, 0, '2') as { hint: string }).hint).not.toContain('200');
  });

  it('prüft die Summe', () => {
    const task = cross('malkreuz(23; 14)');
    expect(checkCrossSum(task, '322')).toEqual({ ok: true });
    expect((checkCrossSum(task, '300') as { hint: string }).hint).toMatch(/alle 4 Teilprodukte/);
    expect((checkCrossSum(task, String(322 - 12)) as { hint: string }).hint).toMatch(/alle Felder mitgezählt/);
  });
});

describe('Waage', () => {
  it('liest negative Zahlen und prüft die Form', () => {
    expect(scale('waage(2; 3; 1; 5)')).toEqual({ a: 2, b: 3, c: 1, d: 5 });
    expect(scale('waage(3; -4; -2; 6)')).toEqual({ a: 3, b: -4, c: -2, d: 6 });
    for (const bad of ['waage(2; 3; 1)', 'waage(2; 3; 1; 5; 1)', 'waage(2; 3; 2; 5)', 'waage(1; 0; 0; 5)', 'waage(100; 0; 1; 5)', 'waage(2; 3; 1; x)', 'waage(2,5; 3; 1; 5)']) {
      expect(parseAnswerTool(bad), bad).toBeNull();
      expect(answerToolError(bad), bad).not.toBeNull();
    }
  });

  it('Ergebnis ist die Lösung, ganz oder als Bruch', () => {
    expect(answerToolResult(parseAnswerTool('waage(2; 3; 1; 5)')!)).toBe('2');
    expect(answerToolResult(parseAnswerTool('waage(2; 3; 0; 6)')!)).toBe('3/2');
    expect(answerToolResult(parseAnswerTool('waage(3; -4; -2; 6)')!)).toBe('2');
    expect(answerToolResult(parseAnswerTool('waage(1; 1; 3; 5)')!)).toBe('−2');
    expect(checkTypedAnswer(answerToolResult(parseAnswerTool('waage(2; 3; 0; 6)')!), '1,5')).toBe(true);
    expect(checkTypedAnswer(answerToolResult(parseAnswerTool('waage(1; 1; 3; 5)')!), '-2')).toBe(true);
  });

  it('jeder Umformschritt behält die Lösung (gleichwertige Gleichung)', () => {
    const task = scale('waage(2; 3; 1; 5)');
    let state = scaleStart(task);
    expect(formatScale(state)).toBe('2x + 3 = x + 5');
    const steps: ScaleOp[] = [
      { kind: 'subx', n: 1 },
      { kind: 'sub', n: 3 },
    ];
    for (const op of steps) {
      const before = formatScale(state);
      state = applyScaleOp(state, op);
      expect(equationsEqual(before, formatScale(state).replace(/−/g, '-')), `${before} → ${formatScale(state)}`).toBe(true);
    }
    expect(formatScale(state)).toBe('x = 2');
    expect(isSolvedScale(state)).toBe(true);
    expect(solvedScaleValue(state)).toEqual({ n: 2, d: 1 });
  });

  it('alle Schrittarten, Brüche und umgekehrte Seiten', () => {
    const task = scale('waage(2; 3; 0; 6)');
    let s = scaleStart(task);
    s = applyScaleOp(s, { kind: 'sub', n: 3 });
    expect(formatScale(s)).toBe('2x = 3');
    expect(isSolvedScale(s)).toBe(false);
    s = applyScaleOp(s, { kind: 'div', n: 2 });
    expect(formatScale(s)).toBe('x = 3/2');
    expect(isSolvedScale(s)).toBe(true);
    s = applyScaleOp(s, { kind: 'swap', n: 1 });
    expect(formatScale(s)).toBe('3/2 = x');
    expect(isSolvedScale(s)).toBe(true);
    expect(solvedScaleValue(s)).toEqual({ n: 3, d: 2 });
    // Negative x-Zahlen: −x = 4 ist noch nicht gelöst; mal −1 löst es.
    let t = scaleStart(scale('waage(-1; 0; 0; 4)'));
    expect(formatScale(t)).toBe('−x = 4');
    expect(isSolvedScale(t)).toBe(false);
    t = applyScaleOp(t, { kind: 'neg', n: 1 });
    expect(formatScale(t)).toBe('x = −4');
    expect(isSolvedScale(t)).toBe(true);
    const f = applyScaleOp(scaleStart(scale('waage(3; 1; 0; 2)')), { kind: 'div', n: 2 });
    expect(formatScale(f)).toBe('(3/2)x + 1/2 = 1');
    expect(() => applyScaleOp(t, { kind: 'div', n: 0 })).toThrow();
    expect(scaleOpLabel({ kind: 'subx', n: 1 })).toBe('− x');
    expect(scaleOpLabel({ kind: 'div', n: 2 })).toBe(': 2');
  });

  it('gibt zu jedem Stand einen passenden Hinweis', () => {
    const s0 = scaleStart(scale('waage(2; 3; 1; 5)'));
    expect(scaleHint(s0)).toMatch(/Auf beiden Seiten steht x/);
    const s1 = applyScaleOp(s0, { kind: 'subx', n: 1 });
    expect(scaleHint(s1)).toMatch(/Neben dem x steht noch \+ 3/);
    const s2 = applyScaleOp(scaleStart(scale('waage(2; 0; 0; 6)')), { kind: 'add', n: 0 });
    expect(scaleHint(s2)).toMatch(/Vor dem x steht noch 2/);
    expect(scaleHint(applyScaleOp(s2, { kind: 'div', n: 2 }))).toMatch(/Fertig: x = 3/);
  });
});

describe('Gerade', () => {
  it('liest die Aufgabe, auch negativ, und verlangt zwei Gitterpunkte', () => {
    expect(line('gerade(2; -1)')).toEqual({ m: 2, b: -1 });
    expect(linePoints({ m: 2, b: -1 }).map((p) => p.x)).toEqual([-2, -1, 0, 1, 2, 3]);
    for (const bad of ['gerade(2)', 'gerade(2; 1; 3)', 'gerade(7; 0)', 'gerade(0; 7)', 'gerade(1,5; 2)', 'gerade(m; 2)']) {
      expect(parseAnswerTool(bad), bad).toBeNull();
    }
    expect(answerToolError('gerade(0; 3)')).toBeNull();
  });

  it('die Antwort ist die Steigung', () => {
    expect(answerToolResult(parseAnswerTool('gerade(2; -1)')!)).toBe('2');
    expect(answerToolResult(parseAnswerTool('gerade(-3; 2)')!)).toBe('−3');
    expect(checkTypedAnswer(answerToolResult(parseAnswerTool('gerade(-3; 2)')!), '-3')).toBe(true);
  });

  it('gibt die Steigung ab, wenn beide Punkte auf der Geraden liegen, sonst die gezeichnete Gleichung', () => {
    const t = line('gerade(2; -1)');
    expect(lineSubmitText(t, { x: 0, y: -1 }, { x: 2, y: 3 })).toBe('2');
    expect(lineSubmitText(t, { x: 0, y: -1 }, { x: 0, y: -1 })).toBeNull();
    // Eine parallele Gerade hat dieselbe Steigung, ist aber falsch: Es wird die Gleichung abgegeben, nie „2“.
    const parallel = lineSubmitText(t, { x: 0, y: 1 }, { x: 1, y: 3 })!;
    expect(parallel).toBe('y = 2x + 1');
    expect(checkTypedAnswer(parallel, '2')).toBe(false);
    expect(checkTypedAnswer(lineSubmitText(t, { x: 0, y: 0 }, { x: 1, y: 3 })!, '2')).toBe(false);
    expect(lineSubmitText(t, { x: 1, y: 1 }, { x: 1, y: 5 })).toBe('x = 1');
  });

  it('Gleichungen und Hinweise', () => {
    expect(lineThrough({ x: 0, y: 3 }, { x: 2, y: 2 })).toBe('y = −(1/2)x + 3');
    expect(lineEquation({ m: 1, b: 0 })).toBe('y = x');
    expect(lineEquation({ m: -1, b: -2 })).toBe('y = −x − 2');
    expect(lineEquation({ m: 0, b: 4 })).toBe('y = 4');
    const t = { m: 2, b: -1 };
    expect(pointHint(t, { x: 1, y: 1 })).toMatch(/liegt auf der Geraden/);
    expect(pointHint(t, { x: 1, y: 2 })).toMatch(/liegt nicht auf.*Setze x = 1 in y = 2x − 1 ein/);
    expect(pointHint(t, { x: 1, y: 2 })).not.toMatch(/y = 1\b/);
    expect(lineHint(t, [])).toMatch(/Schnittpunkt mit der y-Achse/);
    expect(lineHint(t, [{ x: 1, y: 1 }])).toMatch(/zweiten Punkt/);
    expect(lineHint(t, [{ x: 1, y: 1 }, { x: 2, y: 3 }])).toMatch(/Gib die Antwort ab/);
    expect(lineHint(t, [{ x: 1, y: 1 }, { x: 1, y: 1 }])).toMatch(/gleich/);
  });

  it('der Punkt bleibt im Gitter', () => {
    expect(movePoint({ x: 5, y: -5 }, 1, -1)).toEqual({ x: 5, y: -5 });
    expect(movePoint({ x: 0, y: 0 }, -1, 1)).toEqual({ x: -1, y: 1 });
  });
});

describe('Schreibweise im Feld', () => {
  it('Werkzeuge ohne Wort: Namen, Zahlen, Aufruf', () => {
    expect(checkToolShape('malkreuz', ['a', 'b'])).toEqual({ name: 'malkreuz', word: '', numbers: ['a', 'b'] });
    expect(checkToolShape('waage', ['a', 'b', 'c', 'd']).numbers).toHaveLength(4);
    expect(() => checkToolShape('waage', ['a', 'b'])).toThrow(/genau 4 Zahlen/);
    expect(() => checkToolShape('gerade', ['m'])).toThrow(/genau 2 Zahlen/);
    expect(answerToolCode('waage', '', [2, -3, 1, 5])).toBe('waage(2; -3; 1; 5)');
    expect(parseAnswerTool(answerToolCode('gerade', '', [-2, 4]))).toEqual({ kind: 'gerade', task: { m: -2, b: 4 } });
  });
});

describe('Vorlagen mit den neuen Werkzeugen', () => {
  const base: TaskItem = { kind: 'task', id: 't', prompt: 'x', variables: '', solution: '' };
  it('Malkreuz: Zahlen werden eingesetzt, das Produkt ist die Lösung', () => {
    const item: TaskItem = { ...base, prompt: 'Malkreuz: {a} · {b}', variables: 'a: 12..49; b: 11..39', solution: 'a · b', tool: 'malkreuz(a; b)' };
    const tasks = instantiateMany(compileTemplate(item), Rng.fromSeed('m', '1'), 20);
    expect(tasks).toHaveLength(20);
    for (const t of tasks) {
      expect(t.tool).toMatch(/^malkreuz\(\d+; \d+\)$/);
      expect(checkTypedAnswer(answerToolResult(parseAnswerTool(t.tool!)!), t.answer)).toBe(true);
    }
  });

  it('Waage: auch negative Zahlen kommen durch, die Lösung stimmt', () => {
    const item: TaskItem = { ...base, prompt: '{a}x + {b} = {c}x + {d}', variables: 'x: -6..8; a: 2..5; c: -3..1; b: -9..9; d = (a - c) · x + b', solution: 'x', tool: 'waage(a; b; c; d)' };
    const tasks = instantiateMany(compileTemplate(item), Rng.fromSeed('w', '1'), 30);
    expect(tasks.length).toBe(30);
    expect(tasks.some((t) => /waage\([^)]*-/.test(t.tool!))).toBe(true);
    for (const t of tasks) expect(checkTypedAnswer(answerToolResult(parseAnswerTool(t.tool!)!), t.answer), t.tool).toBe(true);
  });

  it('Gerade: negative Steigung und Achsenabschnitt', () => {
    const item: TaskItem = { ...base, prompt: 'y = {m}x + {b}', variables: 'm: -3..3; b: -3..3', solution: 'm', tool: 'gerade(m; b)', conditions: 'm != 0' };
    const tasks = instantiateMany(compileTemplate(item), Rng.fromSeed('g', '1'), 30);
    expect(tasks.length).toBe(30);
    for (const t of tasks) expect(checkTypedAnswer(answerToolResult(parseAnswerTool(t.tool!)!), t.answer), t.tool).toBe(true);
  });

  it('meldet Fehler im Feld auf Deutsch', () => {
    const item: TaskItem = { ...base, variables: 'a: 12..49; b: 11..39', solution: 'a · b' };
    expect(templateProblem({ ...item, tool: 'malkreuz(a)' }, Rng.fromSeed('t', 'c'))).toMatch(/genau 2 Zahlen/);
    expect(templateProblem({ ...item, tool: 'waage(a; b)' }, Rng.fromSeed('t', 'c'))).toMatch(/genau 4 Zahlen/);
    expect(templateProblem({ ...item, tool: 'malkreuz(a; b)' }, Rng.fromSeed('t', 'c'))).toBeNull();
  });
});
