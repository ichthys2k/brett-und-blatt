import { describe, expect, it } from 'vitest';
import { answerToolResult, parabolaEquation, parabolaHint, parabolaPoints, parabolaSubmitText, parabolaThrough, parseAnswerTool, answerToolError, type ParabolaAnswerTool } from '../src/math';

const mk = (spec: string) => (parseAnswerTool(spec) as ParabolaAnswerTool).task;

describe('Werkzeug parabel (#1902)', () => {
  it('liest den Aufruf und liefert den Formfaktor als Antwort', () => {
    expect(parseAnswerTool('parabel(2; 1; -3)')).toEqual({ kind: 'parabel', task: { a: 2, d: 1, e: -3 } });
    expect(answerToolResult(parseAnswerTool('parabel(-1; 0; 2)')!)).toMatch(/^[-−]1$/);
  });
  it('lehnt unbrauchbare Aufgaben ab', () => {
    expect(answerToolError('parabel(0; 0; 0)')).toMatch(/nicht 0/);
    expect(answerToolError('parabel(4; 0; 0)')).toMatch(/−3 bis 3/);
    expect(answerToolError('parabel(1; 6; 0)')).toMatch(/Scheitel/);
    expect(answerToolError('parabel(3; 0; 5)')).toMatch(/kein Punkt/);
    expect(answerToolError('parabel(1; 0)')).not.toBeNull();
  });
  it('schreibt die Gleichung lesbar', () => {
    expect(parabolaEquation({ a: 2, d: 1, e: 3 })).toBe('y = 2(x − 1)² + 3');
    expect(parabolaEquation({ a: -1, d: 0, e: 0 })).toBe('y = −x²');
    expect(parabolaEquation({ a: 1, d: -2, e: -1 })).toBe('y = (x + 2)² − 1');
  });
  it('Gitterpunkte ohne Scheitel', () => {
    expect(parabolaPoints({ a: 1, d: 0, e: 0 }).map((p) => [p.x, p.y])).toEqual([[-2, 4], [-1, 1], [1, 1], [2, 4]]);
  });
  it('gibt a ab, wenn Scheitel und Punkt stimmen, sonst die gezeichnete Parabel', () => {
    const t = mk('parabel(1; 0; 0)');
    expect(parabolaSubmitText(t, { x: 0, y: 0 }, { x: 2, y: 4 })).toBe('1');
    expect(parabolaSubmitText(t, { x: 0, y: 0 }, { x: 0, y: 0 })).toBeNull();
    expect(parabolaSubmitText(t, { x: 1, y: 0 }, { x: 2, y: 1 })).toBe('y = (x − 1)²');
    expect(parabolaSubmitText(t, { x: 0, y: 0 }, { x: 1, y: 2 })).toBe('y = 2x²');
    expect(parabolaThrough({ x: 3, y: 0 }, { x: 3, y: 2 })).toBe('x = 3');
  });
  it('Hinweise führen vom Scheitel zum Punkt', () => {
    const t = mk('parabel(1; 0; 0)');
    expect(parabolaHint(t, [])).toMatch(/Scheitel A/);
    expect(parabolaHint(t, [{ x: 1, y: 1 }])).toMatch(/stimmt noch nicht/);
    expect(parabolaHint(t, [{ x: 0, y: 0 }])).toMatch(/zweiten Punkt/);
    expect(parabolaHint(t, [{ x: 0, y: 0 }, { x: 1, y: 3 }])).toMatch(/liegt nicht auf der Parabel/);
    expect(parabolaHint(t, [{ x: 0, y: 0 }, { x: 1, y: 1 }])).toMatch(/Gib die Antwort ab/);
  });
});
