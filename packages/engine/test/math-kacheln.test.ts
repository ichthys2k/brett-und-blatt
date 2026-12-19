import { describe, expect, it } from 'vitest';
import {
  addBoth,
  addTile,
  answerToolError,
  answerToolResult,
  boardTerm,
  canDivide,
  cancelAll,
  cancelPair,
  checkRewriteStep,
  checkTypedAnswer,
  divideGroups,
  expectedTile,
  fillCell,
  flipAll,
  flipTile,
  isRewriteFinal,
  parseAnswerTool,
  parseRewriteOp,
  rectFilled,
  rectLayout,
  rewriteResult,
  rewriteStart,
  rewriteSubmitText,
  tileStart,
  tileStatus,
  tileSubmitText,
  tileTaskText,
  zeroPairCount,
  type TileBoard,
  type TileTask,
} from '../src';

/* Algebra-Kacheln und Termumformen (#1972). */

const tiles = (spec: string): TileTask => {
  const tool = parseAnswerTool(spec);
  if (tool?.kind !== 'kacheln') throw new Error(spec);
  return tool.task;
};
const rewrite = (spec: string) => {
  const tool = parseAnswerTool(spec);
  if (tool?.kind !== 'umformen') throw new Error(spec);
  return tool.task;
};
const must = <T>(v: T | null | string): T => {
  if (v === null || typeof v === 'string') throw new Error(String(v));
  return v;
};

describe('Kacheln: Aufruf', () => {
  it('liest alle drei Arten und rechnet die Antwort', () => {
    expect(answerToolResult(parseAnswerTool('kacheln(zusammenfassen; 2; 3; -1; 1; 1)')!)).toBe('1');
    expect(answerToolResult(parseAnswerTool('kacheln(zusammenfassen; 2; 3; -1; 1; 0)')!)).toBe('4');
    expect(answerToolResult(parseAnswerTool('kacheln(ausmultiplizieren; 2; 3; 1)')!)).toBe('5');
    expect(answerToolResult(parseAnswerTool('kacheln(ausmultiplizieren; -2; 3; 0)')!)).toBe('−6');
    expect(answerToolResult(parseAnswerTool('kacheln(gleichung; 3; 2; 1; 8)')!)).toBe('3');
    expect(answerToolResult(parseAnswerTool('kacheln(gleichung; 2; 1; 0; 2)')!)).toBe('1/2');
  });
  it('weist Ungültiges ab', () => {
    expect(answerToolError('kacheln(zusammenfassen; 2; 3; -1; 1; 2)')).toMatch(/letzte Zahl/);
    expect(answerToolError('kacheln(ausmultiplizieren; 0; 3; 1)')).toMatch(/ungleich 0/);
    expect(answerToolError('kacheln(gleichung; 2; 1; 2; 5)')).toMatch(/verschieden/);
    expect(answerToolError('kacheln(spielen; 1; 1)')).toMatch(/erwartet/);
    expect(answerToolError('kacheln(zusammenfassen; 2; 3)')).toMatch(/Zahlen/);
  });
});

describe('Kacheln: Ablage', () => {
  it('Zusammenfassen: legen, Nullpaar entfernen, ablesen', () => {
    const task = tiles('kacheln(zusammenfassen; 2; 3; -1; 1; 1)');
    expect(tileTaskText(task)).toBe('2x + 3 − x + 1');
    let b = tileStart(task);
    expect(tileStatus(task, b).ready).toBe(false);
    for (const [kind, neg] of [['x', false], ['x', false], ['one', false], ['one', false], ['one', false], ['x', true], ['one', false]] as const) b = must(addTile(b, kind, neg));
    expect(boardTerm(b)).toBe('x + 4');
    expect(zeroPairCount(b)).toBe(1);
    expect(tileStatus(task, b).ready).toBe(false);
    b = cancelAll(b);
    expect(boardTerm(b)).toBe('x + 4');
    const st = tileStatus(task, b);
    expect(st.ready).toBe(true);
    expect(tileSubmitText(task, b)).toBe(answerToolResult({ kind: 'kacheln', task }));
    expect(st.message).not.toMatch(/Lösung/);
  });
  it('Paarweises Entfernen nur für Nullpaare; Umdrehen', () => {
    let b: TileBoard = { tiles: [], nextId: 1 };
    b = must(addTile(b, 'x', false));
    b = must(addTile(b, 'x', true));
    b = must(addTile(b, 'one', true));
    expect(cancelPair(b, 1, 3)).toBeNull();
    expect(cancelPair(b, 1, 2)?.tiles).toHaveLength(1);
    expect(boardTerm(flipTile(b, 3))).toBe('1');
  });
  it('Rechteck (x − 2)(x + 3)', () => {
    const task = tiles('kacheln(ausmultiplizieren; -2; 3; 0)');
    const layout = rectLayout(task);
    let b: TileBoard = { tiles: [], nextId: 1 };
    expect(typeof fillCell(task, b, 0, 0, 'x', false)).toBe('string');
    for (let r = 0; r < layout.rows.length; r++)
      for (let c = 0; c < layout.cols.length; c++) {
        const e = expectedTile(layout, r, c);
        b = must(fillCell(task, b, r, c, e.kind, e.neg));
      }
    expect(rectFilled(task, b)).toBe(true);
    expect(boardTerm(b)).toBe('x² + 3x − 2x − 6'.replace('3x − 2x', 'x').replace('x² + x', 'x² + x'));
    expect(tileStatus(task, b).ready).toBe(false);
    b = cancelAll(b);
    expect(tileStatus(task, b).ready).toBe(true);
    expect(tileSubmitText(task, b)).toBe('−6');
  });
  it('Gleichung 3x + 2 = x + 8', () => {
    const task = tiles('kacheln(gleichung; 3; 2; 1; 8)');
    let b = tileStart(task);
    expect(canDivide(b).ok).toBe(false);
    b = must(addBoth(b, 'x', true));
    b = must(addBoth(b, 'one', true));
    b = must(addBoth(b, 'one', true));
    b = cancelAll(b);
    expect(boardTerm(b, 0)).toBe('2x');
    expect(boardTerm(b, 1)).toBe('6');
    expect(canDivide(b).groups).toBe(2);
    b = must(divideGroups(b));
    expect(tileStatus(task, b).ready).toBe(true);
    expect(tileSubmitText(task, b)).toBe('3');
  });
  it('Negatives x: erst beide Seiten umdrehen', () => {
    const task = tiles('kacheln(gleichung; -2; 0; 0; 6)');
    const b = tileStart(task);
    expect(canDivide(b).reason).toMatch(/Drehe/);
    const f = flipAll(b);
    expect(canDivide(f).ok).toBe(true);
  });
});

describe('Umformen', () => {
  it('Aufgaben und Ergebnisse', () => {
    expect(rewriteStart(rewrite('umformen(zusammenfassen; 2; 3; -1; 1; 1)'))).toBe('2x + 3 − x + 1');
    expect(rewriteStart(rewrite('umformen(klammer; 3; 2; -4; 5; 0)'))).toBe('3(2x − 4) + 5');
    expect(rewriteResult(rewrite('umformen(klammer; 3; 2; -4; 5; 0)'))).toBe('−7');
    expect(rewriteStart(rewrite('umformen(gleichung; 3; 1; 1; 7)'))).toBe('3x + 1 = x + 7');
    expect(answerToolResult(parseAnswerTool('umformen(gleichung; 3; 1; 1; 7)')!)).toBe('3');
    expect(answerToolError('umformen(klammer; 1; 2; 3; 4; 1)')).toMatch(/Betrag 2/);
  });
  it('prüft Terme auf Gleichwertigkeit mit Hinweis', () => {
    const t = rewrite('umformen(zusammenfassen; 2; 3; -1; 1; 1)');
    expect(checkRewriteStep(t, '2x + 3 − x + 1', 'x + 4')).toEqual({ ok: true });
    expect(checkRewriteStep(t, '2x + 3 − x + 1', '2x + 3 + 1')).toMatchObject({ ok: false });
    const bad = checkRewriteStep(t, '2x + 3 − x + 1', '3x + 4');
    expect(bad.ok).toBe(false);
    expect(!bad.ok && bad.hint).toMatch(/x = 2/);
    expect(checkRewriteStep(t, '2x + 3 − x + 1', '2x + 3 − x + 1').ok).toBe(false);
    expect(isRewriteFinal(t, 'x + 4')).toBe(true);
    expect(isRewriteFinal(t, '2x + 3 − x + 1')).toBe(false);
    expect(rewriteSubmitText(t, 'x + 4')).toBe('1');
  });
  it('prüft Gleichungen samt Umformung', () => {
    const t = rewrite('umformen(gleichung; 3; 1; 1; 7)');
    expect(checkRewriteStep(t, '3x + 1 = x + 7', '2x + 1 = 7', '− x')).toEqual({ ok: true });
    expect(checkRewriteStep(t, '3x + 1 = x + 7', '2x + 1 = 7', '− 2x')).toMatchObject({ ok: false });
    expect(checkRewriteStep(t, '2x + 1 = 7', '2x = 6', '| −1')).toEqual({ ok: true });
    expect(checkRewriteStep(t, '2x = 6', 'x = 3', ': 2')).toEqual({ ok: true });
    expect(checkRewriteStep(t, '2x = 6', 'x = 4', ': 2').ok).toBe(false);
    expect(checkRewriteStep(t, '2x = 6', 'x = 3', 'abc').ok).toBe(false);
    expect(checkRewriteStep(t, '2x = 6', 'x + 3').ok).toBe(false);
    expect(isRewriteFinal(t, 'x = 3')).toBe(true);
    expect(rewriteSubmitText(t, '3 = x')).toBe('3');
    expect(parseRewriteOp('| −3')).toMatchObject({ kind: 'add' });
  });
  it('die Antwort wird wie jede getippte Zahl geprüft', () => {
    expect(checkTypedAnswer(rewriteResult(rewrite('umformen(gleichung; 3; 1; 1; 7)')), '3')).toBe(true);
  });
});

describe('Kacheln: Rechteck mit Vorzahlen und x²-Zusammenfassen', () => {
  it('(2x + 3)(x − 2): Seiten, Ergebnis, Ablesen', () => {
    const task = tiles('kacheln(ausmultiplizieren; 2; 3; 1; -2; 2)');
    expect(tileTaskText(task)).toBe('(2x + 3)(x − 2)');
    // 2x + 3 → zwei x-Streifen und drei Einer; x − 2 → ein Streifen und zwei negative Einer
    const layout = rectLayout(task);
    expect(layout.rows.map((r) => (r.unit ? 1 : 0))).toEqual([0, 0, 1, 1, 1]);
    expect(layout.cols).toHaveLength(3);
    let b: TileBoard = { tiles: [], nextId: 1 };
    for (let r = 0; r < layout.rows.length; r++)
      for (let c = 0; c < layout.cols.length; c++) {
        const e = expectedTile(layout, r, c);
        b = must(fillCell(task, b, r, c, e.kind, e.neg));
      }
    expect(boardTerm(b)).toBe('2x² − x − 6');
    expect(tileSubmitText(task, cancelAll(b))).toBe('2');
    expect(tileStatus(task, cancelAll(b)).ready).toBe(true);
    for (const [ask, want] of [[2, '2'], [1, '−1'], [0, '−6']] as const) expect(answerToolResult(parseAnswerTool(`kacheln(ausmultiplizieren; 2; 3; 1; -2; ${ask})`)!)).toBe(want);
  });
  it('(2x − 1)(3x − 2) mit negativen Streifen (zwei Minus ergeben Plus)', () => {
    const task = tiles('kacheln(ausmultiplizieren; 2; -1; 3; -2; 1)');
    expect(tileTaskText(task)).toBe('(2x − 1)(3x − 2)');
    expect(answerToolResult(parseAnswerTool('kacheln(ausmultiplizieren; 2; -1; 3; -2; 1)')!)).toBe('−7');
    const layout = rectLayout(task);
    expect(expectedTile(layout, 0, 3)).toEqual({ kind: 'x', neg: true });
    expect(expectedTile(layout, 2, 3)).toEqual({ kind: 'one', neg: false });
    expect(typeof fillCell(task, { tiles: [], nextId: 1 }, 2, 3, 'one', true)).toBe('string');
  });
  it('alte Aufrufe mit drei Zahlen bleiben, zu große Rechtecke werden abgewiesen', () => {
    expect(tileTaskText(tiles('kacheln(ausmultiplizieren; 2; -3; 0)'))).toBe('(x + 2)(x − 3)');
    expect(answerToolError('kacheln(ausmultiplizieren; 3; 4; 3; 4; 1)')).toMatch(/30 Felder/);
    expect(answerToolError('kacheln(ausmultiplizieren; 4; 1; 1; 1; 1)')).toMatch(/höchstens 3/);
    expect(answerToolError('kacheln(ausmultiplizieren; 1; 1; 1; 1)')).toMatch(/3 oder 5/);
  });
  it('x²-Zusammenfassen: 2x² − x + 3 + x² + 2x − 1', () => {
    const task = tiles('kacheln(quadratisch; 2; -1; 3; 1; 2; -1; 2)');
    expect(tileTaskText(task)).toBe('2x² − x + 3 + x² + 2x − 1');
    let b = tileStart(task);
    expect(tileStatus(task, b).ready).toBe(false);
    for (const [kind, neg, n] of [['xx', false, 2], ['x', true, 1], ['one', false, 3], ['xx', false, 1], ['x', false, 2], ['one', true, 1]] as const) for (let i = 0; i < n; i++) b = must(addTile(b, kind, neg));
    expect(boardTerm(b)).toBe('3x² + x + 2');
    expect(tileStatus(task, b).ready).toBe(false); // noch Nullpaare
    b = cancelAll(b);
    expect(zeroPairCount(b)).toBe(0);
    expect(tileStatus(task, b).ready).toBe(true);
    expect(tileSubmitText(task, b)).toBe('3');
    for (const [ask, want] of [[2, '3'], [1, '1'], [0, '2']] as const) expect(answerToolResult(parseAnswerTool(`kacheln(quadratisch; 2; -1; 3; 1; 2; -1; ${ask})`)!)).toBe(want);
  });
  it('x²: fehlende x²-Kacheln melden den Unterschied; ungültige Aufrufe', () => {
    const task = tiles('kacheln(quadratisch; 2; -1; 3; 1; 2; -1; 2)');
    const b = must(addTile(must(addTile(tileStart(task), 'x', false)), 'one', false));
    expect(tileStatus(task, b).message).toMatch(/noch nicht der Term/);
    expect(answerToolError('kacheln(quadratisch; 0; 1; 1; 1; 1; 1; 2)')).toMatch(/ungleich 0/);
    expect(answerToolError('kacheln(quadratisch; 1; 1; 1; 1; 1; 1)')).toMatch(/genau 7/);
    expect(answerToolError('kacheln(quadratisch; 3; 5; 6; 3; 5; 6; 2)')).toMatch(/22 Kacheln/);
  });
});

describe('Umformen: Klammerpaar und binomische Formeln', () => {
  it('Klammer mit −1 und Klammerpaar', () => {
    expect(rewriteStart(rewrite('umformen(klammer; -1; 2; -3; 4; 0)'))).toBe('−(2x − 3) + 4');
    expect(rewriteResult(rewrite('umformen(klammer; -1; 2; -3; 4; 0)'))).toBe('7');
    const t = rewrite('umformen(klammerpaar; 2; 1; 3; -4; 1; -1; 0)');
    expect(rewriteStart(t)).toBe('2(x + 3) − 4(x − 1)');
    expect(rewriteResult(t)).toBe('10');
    expect(rewriteResult(rewrite('umformen(klammerpaar; 2; 1; 3; -4; 1; -1; 1)'))).toBe('−2');
    expect(checkRewriteStep(t, '2(x + 3) − 4(x − 1)', '2x + 6 − 4x + 4')).toEqual({ ok: true });
    expect(checkRewriteStep(t, '2(x + 3) − 4(x − 1)', '2x + 6 − 4x − 4').ok).toBe(false);
    expect(isRewriteFinal(t, '−2x + 10')).toBe(true);
    expect(rewriteSubmitText(t, '−2x + 10')).toBe('10');
  });
  it('erste und zweite binomische Formel', () => {
    const t = rewrite('umformen(binom; 2; 3; 1)');
    expect(rewriteStart(t)).toBe('(2x + 3)²');
    expect(checkRewriteStep(t, '(2x + 3)²', '(2x + 3)(2x + 3)')).toEqual({ ok: true });
    expect(checkRewriteStep(t, '(2x + 3)²', '4x² + 12x + 9')).toEqual({ ok: true });
    const bad = checkRewriteStep(t, '(2x + 3)²', '4x² + 9');
    expect(bad.ok).toBe(false);
    expect(!bad.ok && bad.hint).toMatch(/Für x = /);
    expect(isRewriteFinal(t, '4x² + 12x + 9')).toBe(true);
    expect(isRewriteFinal(t, '(2x + 3)(2x + 3)')).toBe(false);
    expect(rewriteSubmitText(t, '4x² + 12x + 9')).toBe('12');
    expect(rewriteSubmitText(rewrite('umformen(binom; 2; 3; 2)'), '4x² + 12x + 9')).toBe('4');
    const minus = rewrite('umformen(binom; 1; -5; 1)');
    expect(rewriteStart(minus)).toBe('(x − 5)²');
    expect(rewriteResult(minus)).toBe('−10');
    expect(rewriteResult(rewrite('umformen(binom; 3; -2; 0)'))).toBe('4');
  });
  it('dritte binomische Formel', () => {
    const t = rewrite('umformen(dritte; 3; 4; 0)');
    expect(rewriteStart(t)).toBe('(3x + 4)(3x − 4)');
    expect(rewriteResult(t)).toBe('−16');
    expect(rewriteResult(rewrite('umformen(dritte; 3; 4; 2)'))).toBe('9');
    expect(checkRewriteStep(t, '(3x + 4)(3x − 4)', '9x² − 16')).toEqual({ ok: true });
    expect(checkRewriteStep(t, '(3x + 4)(3x − 4)', '9x² − 8x − 16').ok).toBe(false);
    expect(isRewriteFinal(t, '9x² − 16')).toBe(true);
    expect(answerToolError('umformen(dritte; 3; 4; 1)')).toMatch(/2 oder 0/);
    expect(answerToolError('umformen(dritte; 3; -4; 0)')).toMatch(/positiv/);
    expect(answerToolError('umformen(binom; 5; 1; 1)')).toMatch(/1 bis 4/);
    expect(answerToolError('umformen(binom; 2; 0; 1)')).toMatch(/ungleich 0/);
  });
});
