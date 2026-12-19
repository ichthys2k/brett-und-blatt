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
