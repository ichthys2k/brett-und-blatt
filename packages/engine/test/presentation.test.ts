import { describe, expect, it } from 'vitest';
import { applyWorksheetCommand, createWorksheet, renderWorksheet, slideHasSolution, worksheetSlides, type Worksheet } from '../src/anki';
import { compilePlot, niceStep, normalizePlotTerm, plotPath } from '../src/math';

const params = { a: 2, b: -1, c: 3 };
const at = (term: string, x: number) => compilePlot(term).value(x, params);

describe('Funktionsplotter (#2247)', () => {
  it('versteht die Schreibweisen aus dem Unterricht', () => {
    expect(at('y = 2x + 1', 3)).toBe(7);
    expect(at('f(x) = ax² + bx + c', 2)).toBe(9);
    expect(at('a(x - 1)^2', 3)).toBe(8);
    expect(at('2,5·x', 2)).toBe(5);
    expect(at('-x^2', 3)).toBe(-9);
    expect(at('1/x', 4)).toBe(0.25);
    expect(at('2 sin(πx)', 0.5)).toBeCloseTo(2);
    expect(at('abs(x) + max(x; 1)', -2)).toBe(3);
    expect(at('exp(ln(x))', 5)).toBeCloseTo(5);
    expect(at('wurzel(x)', 9)).toBe(3);
    expect(at('√x', -1)).toBeNaN();
    expect(normalizePlotTerm('abs(x)')).toBe('abs(x)');
    expect(compilePlot('a*x + c').params).toEqual(['a', 'c']);
  });
  it('lehnt Unbekanntes mit einer Meldung ab', () => {
    for (const bad of ['', 'y + 1', 'x +', 'foo(x)', 'alert(1)', 'ggt(x; 2)', 'constructor(x)']) expect(() => compilePlot(bad), bad).toThrow();
  });
  it('trennt den Graphen an Polstellen und Lücken', () => {
    const view = { xMin: -5, xMax: 5, yMin: -5, yMax: 5 };
    expect(plotPath(compilePlot('1/x'), params, view, 100, 100).match(/M/g)).toHaveLength(2);
    expect(plotPath(compilePlot('x'), params, view, 100, 100).match(/M/g)).toHaveLength(1);
    expect(plotPath(compilePlot('sqrt(x)'), params, view, 100, 100).startsWith('M50.00 50.00')).toBe(true);
    expect(plotPath(compilePlot('x'), params, view, 100, 100)).not.toContain('NaN');
    expect(niceStep(10)).toBe(1);
    expect(niceStep(40)).toBe(5);
  });
});

describe('Folien zum Vorführen (#2247)', () => {
  const sheet = (): Worksheet => {
    let s = createWorksheet('b1', 1, { title: 'Probe', subject: 'Mathe', grade: '6' });
    const add = (block: Parameters<typeof applyWorksheetCommand>[1] extends infer C ? (C extends { type: 'addBlock'; block: infer B } ? B : never) : never) => (s = applyWorksheetCommand(s, { type: 'addBlock', block }));
    add({ id: 'h', type: 'heading', text: 'Brüche' });
    add({ id: 't', type: 'text', text: 'Lies genau.' });
    add({ id: 'sp', type: 'space', style: 'grid', height: 20 });
    add({ id: 'e', type: 'exercise', form: 'term', prompt: 'Erkläre.', items: [{ id: 'p', kind: 'pair', a: 'Zähler', b: 'oben' }, { id: 'q', kind: 'pair', a: 'Nenner', b: 'unten' }], perItem: 1, points: 1, space: 10, columns: 1 });
    add({ id: 'm', type: 'exercise', form: 'match', prompt: 'Ordne zu.', items: [{ id: 'p', kind: 'pair', a: '1/2', b: 'halb' }, { id: 'q', kind: 'pair', a: '1/4', b: 'viertel' }], perItem: 1, points: 1, space: 0, columns: 1 });
    add({ id: 'h2', type: 'heading', text: 'Ende' });
    return s;
  };
  it('gibt je Teilaufgabe eine Folie, Zuordnen als eine, ohne Schreibflächen', () => {
    const s = sheet();
    const slides = worksheetSlides(s, renderWorksheet(s).versions[0]!);
    expect(slides.map((x) => x.type)).toEqual(['title', 'text', 'question', 'question', 'match', 'text']);
    expect(slides[1]).toMatchObject({ heading: 'Brüche', text: 'Lies genau.' });
    expect(slides[5]).toMatchObject({ heading: 'Ende', text: '' });
    expect(slides.filter(slideHasSolution)).toHaveLength(3);
  });
});
